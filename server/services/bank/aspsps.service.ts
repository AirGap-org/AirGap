import {
    createEnableBankingClient,
    decryptEnableBankingPrivateKey,
    type EnableBankingClient,
    type EnableBankingClientOptions,
    type EnableBankingFetch
} from '#server/utils/enableBanking'
import { bankError } from '#server/utils/bankErrors'
import {
    BANK_ASPSP_CACHE_TTL_MS,
    BANK_ASPSP_SEARCH_MAX_LENGTH,
    normalizeBankSearchText,
    sortBankAspsps,
    type BankAspsp
} from '~~/shared/bank'
import { getBankConnection } from './connection.service'

/**
 * Liste des banques disponibles chez Enable Banking.
 *
 * La liste est commune à tous les utilisateurs et change rarement : elle est
 * mise en cache une heure pour éviter de consommer inutilement le rate-limit
 * de l'API. Aucune donnée personnelle n'est mise en cache.
 */

export interface BankAspspsDeps {
    fetchImpl?: EnableBankingFetch
    createClient?: (options: EnableBankingClientOptions) => EnableBankingClient
    baseUrl?: string
    now?: Date
    /** Injectable pour les tests : évite d'utiliser le storage Nitro. */
    cache?: BankAspspsCache
}

export type BankAspspsCache = {
    get: (key: string) => Promise<{ fetchedAt: number, aspsps: BankAspsp[] } | null>
    set: (key: string, value: { fetchedAt: number, aspsps: BankAspsp[] }) => Promise<void>
}

type EnableBankingAspsp = {
    name?: unknown
    country?: unknown
    beta?: unknown
    psu_types?: unknown
    maximum_consent_validity?: unknown
    bic?: unknown
}

type EnableBankingAspspsResponse = {
    aspsps?: unknown
}

const cacheKey = (country: string): string => `bank:aspsps:${country}`

const getDefaultCache = (): BankAspspsCache => {
    const storage = useStorage('cache')

    return {
        get: (key) => storage.getItem<{ fetchedAt: number, aspsps: BankAspsp[] }>(key),
        set: (key, value) => storage.setItem(key, value)
    }
}

const readString = (value: unknown, maxLength: number): string | null => {
    if (typeof value !== 'string') return null

    const trimmed = value.trim()

    return trimmed ? trimmed.slice(0, maxLength) : null
}

const normalizeAspsp = (value: unknown): BankAspsp | null => {
    if (!value || typeof value !== 'object') return null

    const raw = value as EnableBankingAspsp
    const name = readString(raw.name, 255)
    // Le pays doit faire exactement deux caractères : on ne le tronque pas.
    const country = typeof raw.country === 'string' ? raw.country.trim().toUpperCase() : ''

    if (!name || !/^[A-Z]{2}$/.test(country)) return null

    const psuTypes = Array.isArray(raw.psu_types)
        ? raw.psu_types
            .map((entry) => readString(entry, 32))
            .filter((entry): entry is string => Boolean(entry))
        : []

    const validitySeconds = typeof raw.maximum_consent_validity === 'number'
        ? raw.maximum_consent_validity
        : Number(raw.maximum_consent_validity)
    const maximumConsentValidityDays = Number.isFinite(validitySeconds) && validitySeconds > 0
        ? Math.floor(validitySeconds / 86_400)
        : null

    return {
        name,
        country,
        beta: raw.beta === true,
        psuTypes,
        maximumConsentValidityDays,
        bic: readString(raw.bic, 11)
    }
}

/** Normalise et déduplique la réponse `GET /aspsps`. */
export const normalizeBankAspsps = (payload: unknown): BankAspsp[] => {
    if (!payload || typeof payload !== 'object') return []

    const raw = payload as EnableBankingAspspsResponse
    if (!Array.isArray(raw.aspsps)) return []

    const byName = new Map<string, BankAspsp>()

    for (const entry of raw.aspsps) {
        const aspsp = normalizeAspsp(entry)
        if (!aspsp) continue

        const key = `${aspsp.country}:${normalizeBankSearchText(aspsp.name)}`
        if (!byName.has(key)) byName.set(key, aspsp)
    }

    return sortBankAspsps([...byName.values()])
}

const filterAspsps = (aspsps: BankAspsp[], search: string): BankAspsp[] => {
    const query = normalizeBankSearchText(search.slice(0, BANK_ASPSP_SEARCH_MAX_LENGTH))
    if (!query) return aspsps

    return aspsps.filter((aspsp) => {
        const haystack = normalizeBankSearchText([
            aspsp.name,
            aspsp.bic ?? '',
            ...aspsp.psuTypes
        ].join(' '))

        return haystack.includes(query)
    })
}

/**
 * Renvoie les banques d'un pays, avec cache et filtre de recherche.
 *
 * L'utilisateur doit avoir une application Enable Banking active : la liste
 * est interrogée avec son propre App ID, comme le reste de l'API.
 */
export const listBankAspsps = async (
    userId: string,
    options: { country: string, search?: string },
    deps: BankAspspsDeps = {}
): Promise<{ aspsps: BankAspsp[], country: string, cached: boolean }> => {
    const country = options.country.trim().toUpperCase()

    if (!/^[A-Z]{2}$/.test(country)) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const connection = await getBankConnection(userId)

    if (!connection) throw bankError('BANK_NOT_CONFIGURED')
    if (connection.status !== 'active') throw bankError('BANK_NOT_VERIFIED')

    const now = deps.now ?? new Date()
    const cache = deps.cache ?? getDefaultCache()
    const key = cacheKey(country)

    const cachedEntry = await cache.get(key)
    if (cachedEntry && now.getTime() - cachedEntry.fetchedAt < BANK_ASPSP_CACHE_TTL_MS) {
        return {
            aspsps: filterAspsps(cachedEntry.aspsps, options.search ?? ''),
            country,
            cached: true
        }
    }

    const privateKeyPem = decryptEnableBankingPrivateKey(connection.encryptedPrivateKey)
    const createClient = deps.createClient ?? createEnableBankingClient
    const client = createClient({
        appId: connection.appId,
        privateKeyPem,
        fetchImpl: deps.fetchImpl,
        baseUrl: deps.baseUrl
    })

    const payload = await client.get<EnableBankingAspspsResponse>('/aspsps', {
        country,
        psu_type: 'personal'
    })
    const aspsps = normalizeBankAspsps(payload)

    await cache.set(key, { fetchedAt: now.getTime(), aspsps })

    return {
        aspsps: filterAspsps(aspsps, options.search ?? ''),
        country,
        cached: false
    }
}
