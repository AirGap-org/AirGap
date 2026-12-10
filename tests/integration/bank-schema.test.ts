import { randomBytes, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import {
    accounts,
    bankAccounts,
    bankAuthRequests,
    bankConnections,
    bankSessions,
    bankSyncRuns,
    transactions,
    users,
} from '~~/drizzle/schema'
import { createAccount, createUser, resetDb } from '../helpers/db'

const createConnection = async (userId: string, appId = randomUUID()) => {
    const [connection] = await db.insert(bankConnections).values({
        userId,
        appId,
        encryptedPrivateKey: 'v2:fake',
        keyFingerprint: 'a'.repeat(64),
        redirectUrl: 'http://localhost:3101/callback',
    }).returning()

    if (!connection) throw new Error('Connection not created')
    return connection
}

const createSession = async (userId: string, connectionId: string) => {
    const [session] = await db.insert(bankSessions).values({
        userId,
        connectionId,
        externalSessionId: randomUUID(),
        aspspName: 'Nordea',
        aspspCountry: 'FI',
        accessValidUntil: new Date('2027-01-01T00:00:00Z'),
    }).returning()

    if (!session) throw new Error('Session not created')
    return session
}

const createBankAccount = async (
    userId: string,
    connectionId: string,
    bankSessionId: string,
    identificationHash = randomUUID(),
) => {
    const [account] = await db.insert(bankAccounts).values({
        userId,
        connectionId,
        bankSessionId,
        externalAccountUid: randomUUID(),
        identificationHash,
    }).returning()

    if (!account) throw new Error('Bank account not created')
    return account
}

const createAuthRequest = async (userId: string, connectionId: string) => {
    const [request] = await db.insert(bankAuthRequests).values({
        userId,
        connectionId,
        stateHash: randomBytes(32).toString('hex'),
        aspspName: 'Nordea',
        aspspCountry: 'FI',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    }).returning()

    if (!request) throw new Error('Auth request not created')
    return request
}

const createSyncRun = async (userId: string, connectionId: string, bankSessionId: string) => {
    const [run] = await db.insert(bankSyncRuns).values({
        userId,
        connectionId,
        bankSessionId,
    }).returning()

    if (!run) throw new Error('Sync run not created')
    return run
}

const createBankTransaction = async (userId: string, externalId: string | null, source = 'enablebanking') => {
    const [transaction] = await db.insert(transactions).values({
        userId,
        typeTransaction: 'depense',
        description: 'Transaction bancaire',
        devise: 'EUR',
        amount: '10',
        recurrence: 'Aucune',
        startRecurrence: new Date('2026-01-01T00:00:00Z'),
        date: new Date('2026-01-01T00:00:00Z'),
        source,
        externalId,
    }).returning()

    if (!transaction) throw new Error('Transaction not created')
    return transaction
}

describe('migration 0012_bank_sync', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('applique les valeurs par défaut des transactions', async () => {
        const user = await createUser()
        const transaction = await createBankTransaction(user.id, null)

        expect(transaction.source).toBe('enablebanking')
        expect(transaction.externalId).toBeNull()

        const [legacy] = await db.insert(transactions).values({
            userId: user.id,
            typeTransaction: 'depense',
            description: 'Sans source explicite',
            devise: 'EUR',
            amount: '5',
            recurrence: 'Aucune',
            startRecurrence: new Date('2026-01-01T00:00:00Z'),
        }).returning()

        expect(legacy?.source).toBe('manual')
    })

    it('impose un appId unique', async () => {
        const user = await createUser()
        await createConnection(user.id, 'app-fixe')

        const other = await createUser()
        await expect(createConnection(other.id, 'app-fixe')).rejects.toThrow()
    })

    it('impose (connectionId, identificationHash) unique', async () => {
        const user = await createUser()
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        await createBankAccount(user.id, connection.id, session.id, 'hash-fixe')

        await expect(createBankAccount(user.id, connection.id, session.id, 'hash-fixe')).rejects.toThrow()

        const otherConnection = await createConnection(user.id)
        const otherSession = await createSession(user.id, otherConnection.id)
        await expect(createBankAccount(user.id, otherConnection.id, otherSession.id, 'hash-fixe')).resolves.toBeTruthy()
    })

    it('impose (userId, source, externalId) unique uniquement pour externalId non nul', async () => {
        const user = await createUser()
        await createBankTransaction(user.id, 'external-1')
        await expect(createBankTransaction(user.id, 'external-1')).rejects.toThrow()

        await expect(createBankTransaction(user.id, null)).resolves.toBeTruthy()
        await expect(createBankTransaction(user.id, null)).resolves.toBeTruthy()

        const other = await createUser()
        await expect(createBankTransaction(other.id, 'external-1')).resolves.toBeTruthy()

        await expect(createBankTransaction(user.id, 'external-1', 'manual')).resolves.toBeTruthy()
    })

    it('supprime en cascade les données bancaires avec l’utilisateur', async () => {
        const user = await createUser()
        const linkedAccount = await createAccount(user.id)
        await createAccount(user.id)
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        const bankAccount = await createBankAccount(user.id, connection.id, session.id)
        await db.update(bankAccounts)
            .set({linkedAccountId: linkedAccount.id})
            .where(eq(bankAccounts.id, bankAccount.id))
        await createAuthRequest(user.id, connection.id)
        await createSyncRun(user.id, connection.id, session.id)

        await db.delete(users).where(eq(users.id, user.id))

        expect(await db.select().from(accounts)).toHaveLength(0)
        expect(await db.select().from(bankConnections)).toHaveLength(0)
        expect(await db.select().from(bankSessions)).toHaveLength(0)
        expect(await db.select().from(bankAccounts)).toHaveLength(0)
        expect(await db.select().from(bankAuthRequests)).toHaveLength(0)
        expect(await db.select().from(bankSyncRuns)).toHaveLength(0)
    })

    it('supprime en cascade les enfants d’une connexion', async () => {
        const user = await createUser()
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        await createBankAccount(user.id, connection.id, session.id)
        await createAuthRequest(user.id, connection.id)
        await createSyncRun(user.id, connection.id, session.id)

        await db.delete(bankConnections).where(eq(bankConnections.id, connection.id))

        expect(await db.select().from(bankSessions)).toHaveLength(0)
        expect(await db.select().from(bankAccounts)).toHaveLength(0)
        expect(await db.select().from(bankAuthRequests)).toHaveLength(0)
        expect(await db.select().from(bankSyncRuns)).toHaveLength(0)
    })

    it('met à null linkedAccountId quand le compte AirGap est supprimé', async () => {
        const user = await createUser()
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        const bankAccount = await createBankAccount(user.id, connection.id, session.id)
        const airgapAccount = await createAccount(user.id)

        await db.update(bankAccounts)
            .set({linkedAccountId: airgapAccount.id})
            .where(eq(bankAccounts.id, bankAccount.id))

        await db.delete(accounts).where(eq(accounts.id, airgapAccount.id))

        const [updated] = await db.select().from(bankAccounts).where(eq(bankAccounts.id, bankAccount.id))
        expect(updated?.linkedAccountId).toBeNull()
    })

    it('met à null bankSessionId quand la session expire ou est supprimée', async () => {
        const user = await createUser()
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        const bankAccount = await createBankAccount(user.id, connection.id, session.id)
        const syncRun = await createSyncRun(user.id, connection.id, session.id)

        await db.delete(bankSessions).where(eq(bankSessions.id, session.id))

        const [updatedAccount] = await db.select().from(bankAccounts).where(eq(bankAccounts.id, bankAccount.id))
        const [updatedRun] = await db.select().from(bankSyncRuns).where(eq(bankSyncRuns.id, syncRun.id))
        expect(updatedAccount?.bankSessionId).toBeNull()
        expect(updatedRun?.bankSessionId).toBeNull()
    })
})

describe('migration 0019_bank_sync_running_lock', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('interdit deux runs en cours pour la même connexion', async () => {
        const user = await createUser()
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        await createSyncRun(user.id, connection.id, session.id)

        await expect(createSyncRun(user.id, connection.id, session.id)).rejects.toThrow()

        // Une autre connexion garde son propre verrou.
        const otherConnection = await createConnection(user.id)
        const otherSession = await createSession(user.id, otherConnection.id)
        await expect(createSyncRun(user.id, otherConnection.id, otherSession.id)).resolves.toBeTruthy()
    })

    it('libère le verrou dès que le run est terminé', async () => {
        const user = await createUser()
        const connection = await createConnection(user.id)
        const session = await createSession(user.id, connection.id)
        const run = await createSyncRun(user.id, connection.id, session.id)

        await db.update(bankSyncRuns)
            .set({ status: 'success', finishedAt: new Date('2026-12-08T12:00:00.000Z') })
            .where(eq(bankSyncRuns.id, run.id))

        await expect(createSyncRun(user.id, connection.id, session.id)).resolves.toBeTruthy()
    })
})
