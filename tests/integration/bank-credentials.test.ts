import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { bankConnections } from '~~/drizzle/schema'
import { decryptEnableBankingPrivateKey } from '#server/utils/enableBanking'
import {
    getBankConnection,
    getBankStatus,
    saveBankCredentials,
    verifyBankConnection
} from '#server/services/bank/connection.service'
import { createUser, resetDb } from '../helpers/db'
import {
    DAY_MS,
    TEST_REDIRECT_URL,
    createBankAccount,
    createBankConnection,
    createBankSession,
    createCorruptedBankConnection
} from '../helpers/bank'
import {
    TEST_PRIVATE_KEY_PEM,
    createAppId,
    createApplicationFixture,
    createEnableBankingFetchMock,
    loadEnableBankingFixture
} from '../helpers/enableBanking'

const credentials = (appId = createAppId(), overrides: Record<string, unknown> = {}) => ({
    appId,
    environment: 'SANDBOX' as const,
    mode: 'assisted' as const,
    redirectUrl: TEST_REDIRECT_URL,
    ...overrides
})

describe('bank credentials service', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('génère un certificat en mode assisté sans exposer la clé privée', async () => {
        const user = await createUser()

        const result = await saveBankCredentials(user.id, credentials())

        expect(result.certificatePem).toContain('BEGIN CERTIFICATE')
        expect(result.certificatePem).not.toContain('PRIVATE KEY')
        expect(result.connection.status).toBe('pending')
        expect(result.connection.keyFingerprint).toMatch(/^[0-9a-f]{64}$/)
        expect(result.connection.encryptedPrivateKey).not.toContain('PRIVATE KEY')
        expect(() => decryptEnableBankingPrivateKey(result.connection.encryptedPrivateKey)).not.toThrow()
    })

    it('accepte une clé fournie en mode expert', async () => {
        const user = await createUser()

        const result = await saveBankCredentials(user.id, credentials(createAppId(), {
            mode: 'expert',
            privateKeyPem: TEST_PRIVATE_KEY_PEM
        }))

        expect(result.certificatePem).toBeUndefined()
        expect(result.connection.status).toBe('pending')
        expect(decryptEnableBankingPrivateKey(result.connection.encryptedPrivateKey)).toContain('PRIVATE KEY')
    })

    it('persiste le certificat public et l’expose dans le statut', async () => {
        const user = await createUser()

        const result = await saveBankCredentials(user.id, credentials())

        const [saved] = await db.select()
            .from(bankConnections)
            .where(eq(bankConnections.userId, user.id))

        expect(saved?.certificatePem).toContain('BEGIN CERTIFICATE')
        expect(saved?.certificatePem).not.toContain('PRIVATE KEY')

        const status = await getBankStatus(user.id)
        expect(status.connection?.certificatePem).toBe(result.certificatePem)
        expect(JSON.stringify(status)).not.toContain('PRIVATE KEY')
    })

    it('efface le certificat public en repassant en mode expert', async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials())

        const result = await saveBankCredentials(user.id, credentials(createAppId(), {
            mode: 'expert',
            privateKeyPem: TEST_PRIVATE_KEY_PEM
        }))

        expect(result.connection.certificatePem).toBeNull()
        expect((await getBankStatus(user.id)).connection?.certificatePem).toBeNull()
    })

    it('refuse une clé privée invalide', async () => {
        const user = await createUser()

        await expect(saveBankCredentials(user.id, credentials(createAppId(), {
            mode: 'expert',
            privateKeyPem: 'pas-une-clé'
        }))).rejects.toMatchObject({ code: 'EB_KEY_INVALID' })
    })

    it("refuse l'App ID déjà utilisé par un autre utilisateur", async () => {
        const owner = await createUser()
        const other = await createUser()
        const appId = createAppId()

        await saveBankCredentials(owner.id, credentials(appId))

        await expect(saveBankCredentials(other.id, credentials(appId)))
            .rejects.toMatchObject({ code: 'BANK_APP_ID_TAKEN' })
    })

    it('met à jour le brouillon existant au lieu de créer un doublon', async () => {
        const user = await createUser()

        const first = await saveBankCredentials(user.id, credentials())
        const second = await saveBankCredentials(user.id, credentials(createAppId(), {
            environment: 'PRODUCTION'
        }))

        expect(second.connection.id).toBe(first.connection.id)
        expect(second.connection.environment).toBe('PRODUCTION')
    })

    it('refuse de remplacer une connexion avec un consentement actif', async () => {
        const user = await createUser()
        const saved = await saveBankCredentials(user.id, credentials())
        await createBankSession(user.id, saved.connection.id)

        await expect(saveBankCredentials(user.id, credentials()))
            .rejects.toMatchObject({ code: 'BANK_CONNECTION_EXISTS' })
    })

    it('accepte de remplacer une connexion dont le consentement est expiré', async () => {
        const user = await createUser()
        const saved = await saveBankCredentials(user.id, credentials())
        await createBankSession(user.id, saved.connection.id, {
            accessValidUntil: new Date(Date.now() - DAY_MS)
        })

        const replaced = await saveBankCredentials(user.id, credentials())

        expect(replaced.connection.id).toBe(saved.connection.id)
    })
})

describe('bank verification', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('valide une application correctement configurée', async () => {
        const user = await createUser()
        const saved = await saveBankCredentials(user.id, credentials())
        const fetchImpl = createEnableBankingFetchMock({
            '/application': {
                body: createApplicationFixture({ redirect_urls: [TEST_REDIRECT_URL] })
            }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(result.ok).toBe(true)
        expect(result.error).toBeNull()
        expect(result.checks.map((check) => check.id)).toEqual(['key', 'environment', 'redirect', 'active', 'ais'])
        expect(result.checks.every((check) => check.ok)).toBe(true)
        expect(result.application?.name).toBe('AirGap Sandbox')

        const connection = await db.query.bankConnections.findFirst({
            where: eq(bankConnections.id, saved.connection.id)
        })
        expect(connection?.status).toBe('active')
        expect(connection?.appName).toBe('AirGap Sandbox')
        expect(connection?.verifiedAt).toBeInstanceOf(Date)
    })

    it('détecte une clé refusée par Enable Banking (401)', async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials())
        const fetchImpl = createEnableBankingFetchMock({
            '/application': { status: 401, body: loadEnableBankingFixture('error-401.json') }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(result.ok).toBe(false)
        expect(result.error?.code).toBe('EB_KEY_INVALID')
        expect(result.checks[0]?.id).toBe('key')
        expect(result.checks[0]?.ok).toBe(false)
    })

    it("détecte une URL de redirection absente", async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials())
        const fetchImpl = createEnableBankingFetchMock({
            '/application': {
                body: createApplicationFixture({ redirect_urls: ['https://autre.example/callback'] })
            }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(result.ok).toBe(false)
        expect(result.error?.code).toBe('EB_REDIRECT_MISSING')
        expect(result.checks.find((check) => check.id === 'redirect')?.ok).toBe(false)
    })

    it('détecte une application inactive', async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials())
        const fetchImpl = createEnableBankingFetchMock({
            '/application': {
                body: createApplicationFixture({ active: false, redirect_urls: [TEST_REDIRECT_URL] })
            }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(result.ok).toBe(false)
        expect(result.error?.code).toBe('EB_APP_INACTIVE')
        expect(result.checks.find((check) => check.id === 'active')?.ok).toBe(false)
    })

    it("détecte un environnement différent", async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials(createAppId(), { environment: 'PRODUCTION' }))
        const fetchImpl = createEnableBankingFetchMock({
            '/application': {
                body: createApplicationFixture({ environment: 'SANDBOX', redirect_urls: [TEST_REDIRECT_URL] })
            }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(result.ok).toBe(false)
        expect(result.error?.code).toBe('EB_ENV_MISMATCH')
        expect(result.checks.find((check) => check.id === 'environment')?.ok).toBe(false)
    })

    it('détecte le service AIS absent', async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials())
        const fetchImpl = createEnableBankingFetchMock({
            '/application': {
                body: createApplicationFixture({ services: ['PIS'], redirect_urls: [TEST_REDIRECT_URL] })
            }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(result.ok).toBe(false)
        expect(result.error?.code).toBe('EB_AIS_MISSING')
        expect(result.checks.find((check) => check.id === 'ais')?.ok).toBe(false)
    })

    it('refuse une clé stockée illisible sans appel réseau', async () => {
        const user = await createUser()
        await createCorruptedBankConnection(user.id)
        let called = false
        const fetchImpl = createEnableBankingFetchMock({
            '/application': () => {
                called = true
                return { body: createApplicationFixture() }
            }
        })

        const result = await verifyBankConnection(user.id, {}, { fetchImpl })

        expect(called).toBe(false)
        expect(result.ok).toBe(false)
        expect(result.error?.code).toBe('EB_KEY_INVALID')
    })

    it('exige une connexion configurée', async () => {
        const user = await createUser()

        await expect(verifyBankConnection(user.id)).rejects.toMatchObject({ code: 'BANK_NOT_CONFIGURED' })
    })
})

describe('bank status', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('renvoie un statut vide sans connexion', async () => {
        const user = await createUser()

        const status = await getBankStatus(user.id)

        expect(status).toEqual({
            configured: false,
            connection: null,
            accountsCount: 0,
            lastSyncAt: null,
            consentValidUntil: null,
            consentStatus: null,
            bankName: null
        })
    })

    it('agrège comptes, dernière synchro et expiration du consentement', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const lastSyncedAt = new Date(Date.now() - 60 * 60 * 1000)
        const validUntil = new Date(Date.now() + 30 * DAY_MS)
        await createBankSession(user.id, connection.id, { lastSyncedAt, accessValidUntil: validUntil })
        await createBankAccount(user.id, connection.id)
        await createBankAccount(user.id, connection.id)

        const status = await getBankStatus(user.id)

        expect(status.configured).toBe(true)
        expect(status.connection?.id).toBe(connection.id)
        expect(status.accountsCount).toBe(2)
        expect(status.lastSyncAt?.toISOString()).toBe(lastSyncedAt.toISOString())
        expect(status.consentValidUntil?.toISOString()).toBe(validUntil.toISOString())
        expect(status.consentStatus).toBe('ok')
        expect(status.bankName).toBe('Mock ASPSP')
    })

    it('signale un consentement proche de l’expiration', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(Date.now() + 3 * DAY_MS)
        })

        const status = await getBankStatus(user.id)

        expect(status.consentStatus).toBe('soon')
    })

    it('retient le consentement le plus lointain quand plusieurs sessions existent', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(Date.now() + 3 * DAY_MS)
        })
        const validUntil = new Date(Date.now() + 90 * DAY_MS)
        await createBankSession(user.id, connection.id, { accessValidUntil: validUntil })

        const status = await getBankStatus(user.id)

        expect(status.consentValidUntil?.toISOString()).toBe(validUntil.toISOString())
        expect(status.consentStatus).toBe('ok')
    })

    it("ne renvoie jamais la clé chiffrée ni l'empreinte brute du PEM privé", async () => {
        const user = await createUser()
        await saveBankCredentials(user.id, credentials())

        const serialized = JSON.stringify(await getBankStatus(user.id))

        expect(serialized).not.toContain('encryptedPrivateKey')
        expect(serialized).not.toContain('PRIVATE KEY')
    })
})

describe('bank isolation entre utilisateurs', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it("user B ne lit pas la connexion de user A", async () => {
        const alice = await createUser()
        const bob = await createUser()
        await saveBankCredentials(alice.id, credentials())

        expect(await getBankConnection(bob.id)).toBeNull()
        expect((await getBankStatus(bob.id)).configured).toBe(false)
    })

    it("user B ne peut pas vérifier la connexion de user A", async () => {
        const alice = await createUser()
        const bob = await createUser()
        await saveBankCredentials(alice.id, credentials())

        await expect(verifyBankConnection(bob.id)).rejects.toMatchObject({ code: 'BANK_NOT_CONFIGURED' })
    })
})
