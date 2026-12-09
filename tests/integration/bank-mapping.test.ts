import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { listBankAspsps, type BankAspspsCache } from '#server/services/bank/aspsps.service'
import { getBankAccountsForMapping } from '#server/services/bank/accounts.service'
import { encryptText } from '#server/utils/crypto'
import { createAccount, createUser, resetDb } from '../helpers/db'
import {
    createBankAccount,
    createBankConnection,
    createBankSession,
    DAY_MS
} from '../helpers/bank'
import {
    createEnableBankingFetchMock,
    loadEnableBankingFixture
} from '../helpers/enableBanking'

const NOW = new Date('2026-12-08T12:00:00.000Z')

const createMemoryCache = (): BankAspspsCache & { entries: Map<string, unknown> } => {
    const entries = new Map<string, unknown>()

    return {
        entries,
        get: async (key) => (entries.get(key) as never) ?? null,
        set: async (key, value) => {
            entries.set(key, value)
        }
    }
}

const createAspspsDeps = (cache = createMemoryCache()) => {
    const fetchImpl = createEnableBankingFetchMock({
        '/aspsps': { body: loadEnableBankingFixture('aspsps-fr.json') }
    })

    return {
        fetchImpl,
        cache,
        now: NOW,
        retry: { maxAttempts: 1, sleep: async () => undefined }
    }
}

describe('liste des banques Enable Banking', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('renvoie les banques normalisées puis utilise le cache', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'active' })
        const deps = createAspspsDeps()

        const first = await listBankAspsps(user.id, { country: 'fr' }, deps)

        expect(first.cached).toBe(false)
        expect(first.country).toBe('FR')
        expect(first.aspsps.map((bank) => bank.name)).toEqual(['BBVA', 'Genome', 'Mock ASPSP'])
        expect(deps.fetchImpl.calls).toHaveLength(1)
        expect(new URL(deps.fetchImpl.calls[0]!.url).searchParams.get('country')).toBe('FR')

        const second = await listBankAspsps(user.id, { country: 'FR' }, deps)

        expect(second.cached).toBe(true)
        expect(deps.fetchImpl.calls).toHaveLength(1)
    })

    it('filtre la recherche sans nouvel appel réseau', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'active' })
        const deps = createAspspsDeps()

        await listBankAspsps(user.id, { country: 'FR' }, deps)
        const result = await listBankAspsps(user.id, { country: 'FR', search: 'mock' }, deps)

        expect(result.cached).toBe(true)
        expect(result.aspsps.map((bank) => bank.name)).toEqual(['Mock ASPSP'])
        expect(deps.fetchImpl.calls).toHaveLength(1)
    })

    it('refuse une application non vérifiée ou absente', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'pending' })

        await expect(listBankAspsps(user.id, { country: 'FR' }, createAspspsDeps()))
            .rejects.toMatchObject({ code: 'BANK_NOT_VERIFIED' })

        const other = await createUser()
        await expect(listBankAspsps(other.id, { country: 'FR' }, createAspspsDeps()))
            .rejects.toMatchObject({ code: 'BANK_NOT_CONFIGURED' })
    })

    it('refuse un pays invalide', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'active' })

        await expect(listBankAspsps(user.id, { country: 'France' }, createAspspsDeps()))
            .rejects.toMatchObject({ code: 'BANK_INVALID_INPUT' })
    })

    it('propage une erreur de clé Enable Banking', async () => {
        const user = await createUser()
        await createBankConnection(user.id, { status: 'active' })
        const deps = {
            fetchImpl: createEnableBankingFetchMock({
                '/aspsps': { status: 401, body: loadEnableBankingFixture('error-401.json') }
            }),
            cache: createMemoryCache(),
            now: NOW
        }

        await expect(listBankAspsps(user.id, { country: 'FR' }, deps))
            .rejects.toMatchObject({ code: 'EB_KEY_INVALID' })
    })
})

describe('comptes bancaires pour le mapping', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('renvoie les comptes de la session active avec IBAN masqué', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(NOW.getTime() + 30 * DAY_MS)
        })
        const linked = await createAccount(user.id)
        await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            name: 'Compte courant',
            iban: encryptText('FR7630006000011234567890189'),
            currency: 'EUR',
            status: 'linked',
            linkedAccountId: linked.id,
            lastBalance: '-952.280'
        })

        const result = await getBankAccountsForMapping(user.id, NOW)

        expect(result.session.id).toBe(session.id)
        expect(result.connection.status).toBe('active')
        expect(result.accounts).toHaveLength(1)
        expect(result.accounts[0]).toMatchObject({
            name: 'Compte courant',
            ibanMask: '•••• 0189',
            currency: 'EUR',
            status: 'linked',
            lastBalance: -952.28,
            linkedAccount: { id: linked.id, accountName: linked.accountName }
        })
        expect(JSON.stringify(result)).not.toContain('FR7630006000011234567890189')
    })

    it('ne renvoie que la session active', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const expired = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(NOW.getTime() - DAY_MS)
        })
        const active = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(NOW.getTime() + 30 * DAY_MS)
        })
        await createBankAccount(user.id, connection.id, {
            bankSessionId: expired.id,
            name: 'Ancien compte'
        })
        await createBankAccount(user.id, connection.id, {
            bankSessionId: active.id,
            name: 'Compte actuel'
        })

        const result = await getBankAccountsForMapping(user.id, NOW)

        expect(result.accounts.map((account) => account.name)).toEqual(['Compte actuel'])
    })

    it('signale un consentement expiré sans session active', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(NOW.getTime() - DAY_MS)
        })

        await expect(getBankAccountsForMapping(user.id, NOW))
            .rejects.toMatchObject({ code: 'EB_CONSENT_EXPIRED' })
    })

    it('isole les utilisateurs et tolère un IBAN corrompu', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(NOW.getTime() + 30 * DAY_MS)
        })
        await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            iban: encryptText('valeur-invalide'),
            name: 'Compte corrompu'
        })

        const result = await getBankAccountsForMapping(user.id, NOW)
        expect(result.accounts[0]?.ibanMask).toBeNull()

        const other = await createUser()
        await expect(getBankAccountsForMapping(other.id, NOW))
            .rejects.toMatchObject({ code: 'BANK_NOT_CONFIGURED' })
    })

    it('utilise un hash d’identification unique par compte', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date(NOW.getTime() + 30 * DAY_MS)
        })
        await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            identificationHash: randomUUID(),
            name: 'Compte 1'
        })
        await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            identificationHash: randomUUID(),
            name: 'Compte 2'
        })

        const result = await getBankAccountsForMapping(user.id, NOW)
        expect(result.accounts).toHaveLength(2)
    })
})
