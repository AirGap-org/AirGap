import { beforeEach, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import { db } from '#server/db'
import {
    bankAccounts,
    bankAuthRequests,
    bankConnections,
    bankSessions
} from '~~/drizzle/schema'
import { decryptText } from '#server/utils/crypto'
import { hashBankAuthState } from '#server/utils/bankConsent'
import {
    completeBankAuthorization,
    startBankAuthorization
} from '#server/services/bank/consent.service'
import { createAccount, createUser, resetDb } from '../helpers/db'
import {
    DAY_MS,
    TEST_REDIRECT_URL,
    createBankAccount,
    createBankAuthRequest,
    createBankConnection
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

const loadSessionFixture = (): SessionFixture =>
    loadEnableBankingFixture<SessionFixture>('session.json')

const createActiveConnection = async (userId: string) =>
    createBankConnection(userId, { status: 'active' })

const psu = () => ({ ip: '203.0.113.10', userAgent: 'AirGap test/1.0' })

describe('startBankAuthorization', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('crée une demande avec un state haché et transmet les en-têtes PSU', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const fetchImpl = createEnableBankingFetchMock({
            '/auth': { body: loadEnableBankingFixture('auth.json') }
        })

        const before = Date.now()
        const result = await startBankAuthorization(user.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'fr',
            psu: psu()
        }, { fetchImpl })

        expect(result.url).toBe('https://tilisy-sandbox.enablebanking.com/ais/start?sessionid=00000000-0000-4000-8000-000000000003&locale=EN')
        expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 10 * 60_000 - 5_000)

        const [authRequest] = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.userId, user.id))

        expect(authRequest).toBeDefined()
        expect(authRequest?.connectionId).toBe(connection.id)
        expect(authRequest?.aspspName).toBe('Mock ASPSP')
        expect(authRequest?.aspspCountry).toBe('FR')
        expect(authRequest?.stateHash).toMatch(/^[0-9a-f]{64}$/)
        expect(authRequest?.consumedAt).toBeNull()

        const authCall = fetchImpl.calls[0]
        expect(authCall?.method).toBe('POST')
        const body = authCall?.body as Record<string, unknown> & {
            state: string
            access: { valid_until: string }
            aspsp: { name: string, country: string }
        }

        expect(body).toMatchObject({
            aspsp: { name: 'Mock ASPSP', country: 'FR' },
            redirect_url: TEST_REDIRECT_URL,
            psu_type: 'personal',
            language: 'fr'
        })
        expect(body.state).toMatch(/^[0-9a-f]{64}$/)
        expect(hashBankAuthState(body.state)).toBe(authRequest?.stateHash)
        expect(JSON.stringify(authRequest)).not.toContain(body.state)
        expect(new Date(body.access.valid_until).getTime())
            .toBeGreaterThanOrEqual(before + 90 * DAY_MS - 5_000)

        // En-têtes PSU transmis tels quels.
        expect(authCall?.headers['psu-ip-address']).toBe('203.0.113.10')
        expect(authCall?.headers['psu-user-agent']).toBe('AirGap test/1.0')
    })

    it('exige une connexion configurée', async () => {
        const user = await createUser()

        await expect(startBankAuthorization(user.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        })).rejects.toMatchObject({ code: 'BANK_NOT_CONFIGURED' })
    })

    it('refuse une connexion non vérifiée', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'pending' })

        await expect(startBankAuthorization(user.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        })).rejects.toMatchObject({ code: 'BANK_NOT_VERIFIED' })
    })

    it('valide le nom et le pays de la banque', async () => {
        const user = await createUser()
        await createActiveConnection(user.id)

        await expect(startBankAuthorization(user.id, {
            aspspName: ' ',
            aspspCountry: 'FR'
        })).rejects.toMatchObject({ code: 'BANK_INVALID_INPUT' })

        await expect(startBankAuthorization(user.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'France'
        })).rejects.toMatchObject({ code: 'BANK_INVALID_INPUT' })
    })

    it("supprime la demande si Enable Banking refuse l'autorisation", async () => {
        const user = await createUser()
        await createActiveConnection(user.id)
        const fetchImpl = createEnableBankingFetchMock({
            '/auth': { status: 403, body: loadEnableBankingFixture('error-403.json') }
        })

        await expect(startBankAuthorization(user.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'EB_APP_INACTIVE' })

        const rows = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.userId, user.id))

        expect(rows).toHaveLength(0)
        expect(fetchImpl.calls).toHaveLength(1)
    })

    it('nettoie les demandes expirées depuis plus de 24 h', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { request: stale } = await createBankAuthRequest(user.id, connection.id, {
            expiresAt: new Date(Date.now() - 2 * DAY_MS)
        })
        const { request: recent } = await createBankAuthRequest(user.id, connection.id, {
            expiresAt: new Date(Date.now() - 60 * 60_000)
        })

        await startBankAuthorization(user.id, {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        }, {
            fetchImpl: createEnableBankingFetchMock({
                '/auth': { body: loadEnableBankingFixture('auth.json') }
            })
        })

        const rows = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.userId, user.id))
        const ids = rows.map((row) => row.id)

        expect(ids).not.toContain(stale.id)
        expect(ids).toContain(recent.id)
        expect(rows).toHaveLength(2)
    })
})

describe('completeBankAuthorization', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('crée la session et les comptes, avec IBAN chiffré', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { request, state } = await createBankAuthRequest(user.id, connection.id)
        const fixture = loadSessionFixture()
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions': { body: fixture }
        })

        const result = await completeBankAuthorization(user.id, {
            state,
            code: 'code-test',
            psu: psu()
        }, { fetchImpl })

        expect(result.externalSessionId).toBe(fixture.session_id)
        expect(result.accountsCount).toBe(3)

        const [session] = await db.select().from(bankSessions)
            .where(eq(bankSessions.userId, user.id))
        expect(session?.externalSessionId).toBe(fixture.session_id)
        expect(session?.aspspName).toBe('Nordea')
        expect(session?.aspspCountry).toBe('FI')
        expect(session?.status).toBe('AUTHORIZED')
        expect(session?.accessValidUntil.toISOString()).toBe(
            new Date(fixture.access.valid_until).toISOString()
        )

        const accounts = await db.select().from(bankAccounts)
            .where(eq(bankAccounts.userId, user.id))
        expect(accounts).toHaveLength(3)

        const first = accounts.find((account) => account.externalAccountUid === fixture.accounts[0]?.uid)
        expect(first?.identificationHash).toBe(fixture.accounts[0]?.identification_hash)
        expect(first?.name).toBe('Compte de test A')
        expect(first?.currency).toBe('EUR')
        expect(first?.status).toBe('pending')
        expect(first?.iban).toMatch(/^v2:/)
        expect(first?.iban).not.toContain('FI0000000000000001')
        expect(first?.iban ? decryptText(first.iban) : null).toBe('FI0000000000000001')

        const [consumed] = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.id, request.id))
        expect(consumed?.consumedAt).toBeInstanceOf(Date)

        const [updatedConnection] = await db.select().from(bankConnections)
            .where(eq(bankConnections.id, connection.id))
        expect(updatedConnection?.status).toBe('active')

        const sessionCall = fetchImpl.calls[0]
        expect(sessionCall?.body).toEqual({ code: 'code-test' })
        expect(sessionCall?.headers['psu-ip-address']).toBe('203.0.113.10')
        expect(sessionCall?.headers['psu-user-agent']).toBe('AirGap test/1.0')
    })

    it('préserve le rattachement AirGap lors d’un remapping', async () => {
        const user = await createUser()
        const linkedAccount = await createAccount(user.id)
        const connection = await createActiveConnection(user.id)
        const fixture = loadSessionFixture()
        const fixtureAccount = fixture.accounts[0]!

        await createBankAccount(user.id, connection.id, {
            externalAccountUid: fixtureAccount.uid,
            identificationHash: fixtureAccount.identification_hash,
            linkedAccountId: linkedAccount.id,
            status: 'linked',
            syncFromDate: new Date('2026-01-01T00:00:00Z')
        })

        const { state } = await createBankAuthRequest(user.id, connection.id)

        const result = await completeBankAuthorization(user.id, { state, code: 'code-remap' }, {
            fetchImpl: createEnableBankingFetchMock({ '/sessions': { body: fixture } })
        })

        expect(result.accountsCount).toBe(3)

        const accounts = await db.select().from(bankAccounts)
            .where(eq(bankAccounts.userId, user.id))
        expect(accounts).toHaveLength(3)

        const remapped = accounts.find((account) => account.externalAccountUid === fixtureAccount.uid)
        expect(remapped?.linkedAccountId).toBe(linkedAccount.id)
        expect(remapped?.status).toBe('linked')
        expect(remapped?.syncFromDate?.toISOString()).toBe('2026-01-01T00:00:00.000Z')
        expect(remapped?.bankSessionId).not.toBeNull()
    })

    it('rejette un state absent ou mal formé sans appel réseau', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        await createBankAuthRequest(user.id, connection.id)
        const fetchImpl = createEnableBankingFetchMock({})

        await expect(completeBankAuthorization(user.id, {
            state: 'abc',
            code: 'code-test'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'BANK_CONSENT_INVALID_STATE' })

        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('rejette un state expiré sans le consommer', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { request, state } = await createBankAuthRequest(user.id, connection.id, {
            expiresAt: new Date(Date.now() - 1_000)
        })
        const fetchImpl = createEnableBankingFetchMock({})

        await expect(completeBankAuthorization(user.id, {
            state,
            code: 'code-test'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'BANK_CONSENT_INVALID_STATE' })

        const [stored] = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.id, request.id))
        expect(stored?.consumedAt).toBeNull()
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('rejette un state rejoué et ne duplique rien', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { state } = await createBankAuthRequest(user.id, connection.id)
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions': { body: loadSessionFixture() }
        })

        await completeBankAuthorization(user.id, { state, code: 'code-test' }, { fetchImpl })

        await expect(completeBankAuthorization(user.id, {
            state,
            code: 'code-test'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'BANK_CONSENT_INVALID_STATE' })

        expect(fetchImpl.calls).toHaveLength(1)

        const sessions = await db.select().from(bankSessions)
            .where(eq(bankSessions.userId, user.id))
        const accounts = await db.select().from(bankAccounts)
            .where(eq(bankAccounts.userId, user.id))

        expect(sessions).toHaveLength(1)
        expect(accounts).toHaveLength(3)
    })

    it("refuse le state d'un autre utilisateur sans le consommer", async () => {
        const alice = await createUser()
        const bob = await createUser()
        const connection = await createActiveConnection(alice.id)
        const { request, state } = await createBankAuthRequest(alice.id, connection.id)
        const fetchImpl = createEnableBankingFetchMock({})

        await expect(completeBankAuthorization(bob.id, {
            state,
            code: 'code-test'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'BANK_CONSENT_INVALID_STATE' })

        const [stored] = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.id, request.id))
        expect(stored?.consumedAt).toBeNull()
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('consomme le state mais refuse un code manquant', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { request, state } = await createBankAuthRequest(user.id, connection.id)
        const fetchImpl = createEnableBankingFetchMock({})

        await expect(completeBankAuthorization(user.id, {
            state
        }, { fetchImpl })).rejects.toMatchObject({ code: 'BANK_CONSENT_INVALID' })

        const [stored] = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.id, request.id))
        expect(stored?.consumedAt).toBeInstanceOf(Date)
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('traduit un abandon utilisateur', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { state } = await createBankAuthRequest(user.id, connection.id)
        const fetchImpl = createEnableBankingFetchMock({})

        await expect(completeBankAuthorization(user.id, {
            state,
            error: 'access_denied',
            errorDescription: 'Cancelled by user'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'BANK_CONSENT_CANCELLED' })

        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('traduit une autorisation expirée et une erreur banque', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const first = await createBankAuthRequest(user.id, connection.id)

        await expect(completeBankAuthorization(user.id, {
            state: first.state,
            error: 'invalid_request'
        })).rejects.toMatchObject({ code: 'EB_CONSENT_EXPIRED' })

        const second = await createBankAuthRequest(user.id, connection.id)

        await expect(completeBankAuthorization(user.id, {
            state: second.state,
            error: 'server_error'
        })).rejects.toMatchObject({ code: 'EB_BANK_ERROR' })
    })

    it("remonte l'erreur Enable Banking de /sessions", async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { request, state } = await createBankAuthRequest(user.id, connection.id)
        const fetchImpl = createEnableBankingFetchMock({
            '/sessions': { status: 401, body: loadEnableBankingFixture('error-401.json') }
        })

        await expect(completeBankAuthorization(user.id, {
            state,
            code: 'code-test'
        }, { fetchImpl })).rejects.toMatchObject({ code: 'EB_KEY_INVALID' })

        const [stored] = await db.select().from(bankAuthRequests)
            .where(eq(bankAuthRequests.id, request.id))
        expect(stored?.consumedAt).toBeInstanceOf(Date)

        const sessions = await db.select().from(bankSessions)
            .where(eq(bankSessions.userId, user.id))
        expect(sessions).toHaveLength(0)
    })

    it('conserve la session quand aucun compte n’est partagé', async () => {
        const user = await createUser()
        const connection = await createActiveConnection(user.id)
        const { state } = await createBankAuthRequest(user.id, connection.id)
        const fixture = loadSessionFixture()

        const result = await completeBankAuthorization(user.id, {
            state,
            code: 'code-empty'
        }, {
            fetchImpl: createEnableBankingFetchMock({
                '/sessions': { body: { ...fixture, accounts: [] } }
            })
        })

        expect(result.accountsCount).toBe(0)

        const sessions = await db.select().from(bankSessions)
            .where(eq(bankSessions.userId, user.id))
        const accounts = await db.select().from(bankAccounts)
            .where(eq(bankAccounts.userId, user.id))
        const [updatedConnection] = await db.select().from(bankConnections)
            .where(and(
                eq(bankConnections.id, connection.id),
                eq(bankConnections.userId, user.id)
            ))

        expect(sessions).toHaveLength(1)
        expect(accounts).toHaveLength(0)
        expect(updatedConnection?.status).toBe('active')
    })
})
