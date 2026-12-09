import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import {
    accounts,
    bankAccounts,
    bankConnections,
    bankSessions,
    transactions,
    users
} from '~~/drizzle/schema'
import { completeBankAuthorization, reconnectBankAuthorization } from '#server/services/bank/consent.service'
import { getBankStatus } from '#server/services/bank/connection.service'
import {
    disconnectBankConnection,
    revokeBankAccessForUser,
    unlinkBankAccount
} from '#server/services/bank/lifecycle.service'
import { syncBankAccounts } from '#server/services/bank/sync.service'
import { createAccount, createUser, resetDb } from '../helpers/db'
import {
    DAY_MS,
    createBankAccount,
    createBankConnection,
    createBankSession
} from '../helpers/bank'
import {
    createEnableBankingFetchMock,
    loadEnableBankingFixture
} from '../helpers/enableBanking'

type SessionFixture = {
    session_id: string
    accounts: Array<{
        uid: string
        identification_hash: string
        name: string
        currency: string
        account_id: { iban: string | null }
    }>
    aspsp: { name: string, country: string }
    access: { valid_until: string }
}

const sessionFixture = (): SessionFixture => loadEnableBankingFixture<SessionFixture>('session.json')

const createBankTransaction = async (
    userId: string,
    accountId: string,
    overrides: Partial<typeof transactions.$inferInsert> = {}
) => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const [transaction] = await db.insert(transactions).values({
        userId,
        accountId,
        typeTransaction: 'depense',
        description: 'Transaction bancaire',
        devise: 'EUR',
        amount: '10.000',
        recurrence: 'Aucune',
        startRecurrence: now,
        date: now,
        source: 'enablebanking',
        externalId: `tx-${randomUUID()}`,
        ...overrides
    }).returning()

    if (!transaction) throw new Error('Transaction non créée')

    return transaction
}

const countTransactions = async (userId: string): Promise<number> => {
    const rows = await db.select({ id: transactions.id })
        .from(transactions)
        .where(eq(transactions.userId, userId))

    return rows.length
}

describe('reconnexion bancaire', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('relance le consentement sur la banque existante', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'expired' })
        await createBankSession(user.id, connection.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR',
            accessValidUntil: new Date(Date.now() - DAY_MS)
        })
        const fetchImpl = createEnableBankingFetchMock({
            '/auth': { body: loadEnableBankingFixture('auth.json') }
        })

        const result = await reconnectBankAuthorization(user.id, {}, { fetchImpl })

        expect(result.url).toContain('enablebanking.com')
        const authCall = fetchImpl.calls[0]
        expect(authCall?.method).toBe('POST')
        expect((authCall?.body as { aspsp?: unknown }).aspsp).toEqual({
            name: 'Mock ASPSP',
            country: 'FR'
        })
    })

    it('préserve le rattachement et ne crée aucun doublon au retour', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'expired' })
        await createBankSession(user.id, connection.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        })
        const airgapAccount = await createAccount(user.id)
        const fixture = sessionFixture()
        const firstAccount = fixture.accounts[0]!

        await createBankAccount(user.id, connection.id, {
            externalAccountUid: firstAccount.uid,
            identificationHash: firstAccount.identification_hash,
            linkedAccountId: airgapAccount.id,
            status: 'linked'
        })

        const authFetch = createEnableBankingFetchMock({
            '/auth': { body: loadEnableBankingFixture('auth.json') }
        })
        await reconnectBankAuthorization(user.id, {}, { fetchImpl: authFetch })

        const state = (authFetch.calls[0]?.body as { state?: string }).state
        expect(state).toBeTruthy()

        const sessionFetch = createEnableBankingFetchMock({
            '/sessions': { body: fixture }
        })
        const completed = await completeBankAuthorization(user.id, {
            state,
            code: 'authorization-code'
        }, { fetchImpl: sessionFetch })

        const savedAccounts = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.connectionId, connection.id))

        expect(savedAccounts).toHaveLength(fixture.accounts.length)
        const remapped = savedAccounts.find(
            (account) => account.identificationHash === firstAccount.identification_hash
        )

        expect(remapped?.linkedAccountId).toBe(airgapAccount.id)
        expect(remapped?.externalAccountUid).toBe(firstAccount.uid)
        expect(remapped?.bankSessionId).toBe(completed.sessionId)

        const [savedConnection] = await db.select()
            .from(bankConnections)
            .where(eq(bankConnections.id, connection.id))

        expect(savedConnection?.status).toBe('active')
        expect(savedConnection?.encryptedPrivateKey).toBe(connection.encryptedPrivateKey)
    })

    it('refuse une connexion sans session ou non vérifiée', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'active' })

        await expect(reconnectBankAuthorization(user.id))
            .rejects.toMatchObject({ code: 'BANK_NOT_CONFIGURED' })

        const other = await createUser()
        const pending = await createBankConnection(other.id, { status: 'pending' })
        await createBankSession(other.id, pending.id)

        await expect(reconnectBankAuthorization(other.id))
            .rejects.toMatchObject({ code: 'BANK_NOT_VERIFIED' })
    })
})

describe('statut du consentement', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('expose un consentement expiré au lieu de null', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const expiredAt = new Date(Date.now() - DAY_MS)
        await createBankSession(user.id, connection.id, {
            accessValidUntil: expiredAt,
            status: 'AUTHORIZED'
        })

        const status = await getBankStatus(user.id)

        expect(status.consentValidUntil?.toISOString()).toBe(expiredAt.toISOString())
        expect(status.consentStatus).toBe('expired')
    })

    it('ignore les sessions révoquées', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const expiredAt = new Date(Date.now() - DAY_MS)
        await createBankSession(user.id, connection.id, { accessValidUntil: expiredAt })
        await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(Date.now() + 180 * DAY_MS),
            status: 'REVOKED'
        })

        const status = await getBankStatus(user.id)

        expect(status.consentStatus).toBe('expired')
        expect(status.consentValidUntil?.toISOString()).toBe(expiredAt.toISOString())
    })
})

describe('déliement d’un compte bancaire', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('conserve les transactions et ignore les synchronisations suivantes', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id)
        const airgapAccount = await createAccount(user.id)
        const bankAccount = await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            linkedAccountId: airgapAccount.id,
            status: 'linked'
        })
        await createBankTransaction(user.id, airgapAccount.id)
        await createBankTransaction(user.id, airgapAccount.id)
        await createBankTransaction(user.id, airgapAccount.id, {
            source: 'manual',
            externalId: null
        })

        const result = await unlinkBankAccount(user.id, bankAccount.id)

        expect(result).toEqual({
            unlinked: true,
            airgapAccountId: airgapAccount.id
        })

        const [saved] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.id, bankAccount.id))

        expect(saved?.status).toBe('ignored')
        expect(saved?.linkedAccountId).toBeNull()
        expect(await countTransactions(user.id)).toBe(3)

        const fetchImpl = createEnableBankingFetchMock({})
        const sync = await syncBankAccounts(user.id, { mode: 'manual' }, { fetchImpl })

        expect(sync.accounts[0]?.status).toBe('skipped')
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it("interdit de délier le compte d'un autre utilisateur", async () => {
        const owner = await createUser()
        const other = await createUser()
        const connection = await createBankConnection(owner.id, { status: 'active' })
        const bankAccount = await createBankAccount(owner.id, connection.id)

        await expect(unlinkBankAccount(other.id, bankAccount.id))
            .rejects.toMatchObject({ code: 'BANK_ACCOUNT_NOT_FOUND' })

        const [unchanged] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.id, bankAccount.id))

        expect(unchanged?.status).not.toBe('ignored')
    })
})

describe('déconnexion de la banque', () => {
    beforeEach(async () => {
        await resetDb()
    })

    const createDisconnectContext = async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const firstSession = await createBankSession(user.id, connection.id, {
            externalSessionId: 'session-1'
        })
        const secondSession = await createBankSession(user.id, connection.id, {
            externalSessionId: 'session-2'
        })
        const airgapAccount = await createAccount(user.id)
        await createBankAccount(user.id, connection.id, {
            bankSessionId: firstSession.id,
            linkedAccountId: airgapAccount.id,
            status: 'linked'
        })
        await createBankTransaction(user.id, airgapAccount.id)
        await createBankTransaction(user.id, airgapAccount.id)
        await createBankTransaction(user.id, airgapAccount.id, {
            source: 'manual',
            externalId: null
        })

        return { user, connection, airgapAccount, secondSession }
    }

    it('révoque les sessions et conserve les transactions par défaut', async () => {
        const { user, connection } = await createDisconnectContext()
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions/session-1': {},
            '/sessions/session-2': {}
        })

        const result = await disconnectBankConnection(user.id, {}, { fetchImpl })

        expect(result).toMatchObject({
            disconnected: true,
            revokedSessions: 2,
            failedRevocations: 0,
            deletedTransactions: 0,
            keptTransactions: 2
        })
        expect(fetchImpl.calls.map((call) => [call.method, new URL(call.url).pathname]))
            .toEqual([
                ['DELETE', '/sessions/session-1'],
                ['DELETE', '/sessions/session-2']
            ])

        expect(await db.select().from(bankConnections)).toHaveLength(0)
        expect(await db.select().from(bankSessions)).toHaveLength(0)
        expect(await db.select().from(bankAccounts)).toHaveLength(0)
        expect(await db.select().from(transactions)
            .where(and(eq(transactions.userId, user.id), eq(transactions.source, 'enablebanking'))))
            .toHaveLength(2)

        const [savedConnection] = await db.select().from(bankConnections)
            .where(eq(bankConnections.id, connection.id))
        expect(savedConnection).toBeUndefined()
    })

    it('supprime le lot importé sur demande sans toucher aux écritures manuelles', async () => {
        const { user } = await createDisconnectContext()
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions/session-1': {},
            '/sessions/session-2': {}
        })

        const result = await disconnectBankConnection(user.id, {
            deleteImportedTransactions: true
        }, { fetchImpl })

        expect(result.deletedTransactions).toBe(2)
        expect(result.keptTransactions).toBe(0)
        expect(await countTransactions(user.id)).toBe(1)

        const [manual] = await db.select().from(transactions)
            .where(eq(transactions.userId, user.id))
        expect(manual?.source).toBe('manual')
    })

    it('poursuit la suppression locale si la révocation upstream échoue', async () => {
        const { user } = await createDisconnectContext()
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions/session-1': {},
            '/sessions/session-2': { status: 500, body: { message: 'panne' } }
        })

        const result = await disconnectBankConnection(user.id, {}, { fetchImpl })

        expect(result.revokedSessions).toBe(1)
        expect(result.failedRevocations).toBe(1)
        expect(result.disconnected).toBe(true)
        expect(await db.select().from(bankConnections)).toHaveLength(0)
    })

    it('est idempotent sans connexion et isolé entre utilisateurs', async () => {
        const { user, connection } = await createDisconnectContext()
        const other = await createUser()

        const empty = await disconnectBankConnection(other.id)
        expect(empty.disconnected).toBe(false)

        const [stillThere] = await db.select().from(bankConnections)
            .where(eq(bankConnections.id, connection.id))
        expect(stillThere).toBeDefined()

        const fetchImpl = createEnableBankingFetchMock({
            '/sessions/session-1': {},
            '/sessions/session-2': {}
        })
        await disconnectBankConnection(user.id, {}, { fetchImpl })

        const [gone] = await db.select().from(bankConnections)
            .where(eq(bankConnections.id, connection.id))
        expect(gone).toBeUndefined()
    })

    it('révoque et nettoie les données à la suppression du compte utilisateur', async () => {
        const { user } = await createDisconnectContext()
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions/session-1': {},
            '/sessions/session-2': {}
        })

        const result = await revokeBankAccessForUser(user.id, { fetchImpl })

        expect(result.disconnected).toBe(true)
        expect(result.revokedSessions).toBe(2)
        expect(await db.select().from(bankConnections)).toHaveLength(0)
        expect(await countTransactions(user.id)).toBe(3)
    })

    it('supprime les tables bancaires en cascade avec l’utilisateur', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        await createBankSession(user.id, connection.id)
        await createBankAccount(user.id, connection.id)

        await db.delete(users).where(eq(users.id, user.id))

        expect(await db.select().from(bankConnections)).toHaveLength(0)
        expect(await db.select().from(bankSessions)).toHaveLength(0)
        expect(await db.select().from(bankAccounts)).toHaveLength(0)
        expect(await db.select().from(accounts)).toHaveLength(0)
    })
})
