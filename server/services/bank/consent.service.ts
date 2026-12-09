import { and, desc, eq, gt, isNull, lt } from 'drizzle-orm'
import { db } from '#server/db'
import {
    bankAccounts,
    bankAuthRequests,
    bankConnections,
    bankSessions,
    type BankConnection
} from '~~/drizzle/schema'
import {
    createEnableBankingClient,
    decryptEnableBankingPrivateKey,
    type EnableBankingClient,
    type EnableBankingClientOptions,
    type EnableBankingFetch,
    type EnableBankingPsu
} from '#server/utils/enableBanking'
import { bankError } from '#server/utils/bankErrors'
import { encryptText } from '#server/utils/crypto'
import {
    firstQueryValue,
    generateBankAuthState,
    hashBankAuthState,
    isValidBankAuthState,
    mapBankCallbackError,
    parseBankAuthorizationUrl
} from '#server/utils/bankConsent'
import { BANK_AUTH_STATE_TTL_MINUTES, BANK_CONSENT_VALIDITY_DAYS } from '~~/shared/bank'
import { getBankConnection } from './connection.service'

type EnableBankingAuthResponse = {
    url?: unknown
    authorization_id?: unknown
}

type EnableBankingSessionAccount = {
    uid?: unknown
    identification_hash?: unknown
    identification_hashes?: unknown
    name?: unknown
    currency?: unknown
    account_id?: {
        iban?: unknown
    } | null
}

type EnableBankingSessionResponse = {
    session_id?: unknown
    accounts?: unknown
    aspsp?: {
        name?: unknown
        country?: unknown
    } | null
    access?: {
        valid_until?: unknown
    } | null
}

type NormalizedBankAccount = {
    externalAccountUid: string
    identificationHash: string
    iban: string | null
    name: string | null
    currency: string | null
}

export interface BankConsentDeps {
    fetchImpl?: EnableBankingFetch
    createClient?: (options: EnableBankingClientOptions) => EnableBankingClient
    baseUrl?: string
    now?: Date
}

export type StartBankAuthorizationInput = {
    aspspName: string
    aspspCountry: string
    psuType?: 'personal' | 'business'
    psu?: EnableBankingPsu
}

export type StartBankAuthorizationResult = {
    url: string
    expiresAt: Date
    authorizationId: string | null
}

export type CompleteBankAuthorizationInput = {
    state?: unknown
    code?: unknown
    error?: unknown
    errorDescription?: unknown
    psu?: EnableBankingPsu
}

export type CompleteBankAuthorizationResult = {
    sessionId: string
    externalSessionId: string
    accountsCount: number
}

const DAY_MS = 24 * 60 * 60 * 1000

const normalizeText = (value: unknown, maxLength: number): string | null => {
    if (typeof value !== 'string') return null

    const trimmed = value.trim()
    if (!trimmed || trimmed.length > maxLength) return null

    return trimmed
}

const normalizeAccount = (value: unknown): NormalizedBankAccount | null => {
    if (!value || typeof value !== 'object') return null

    const account = value as EnableBankingSessionAccount
    const externalAccountUid = normalizeText(account.uid, 255)
    if (!externalAccountUid) return null

    const primaryHash = normalizeText(account.identification_hash, 255)
    const alternativeHashes = Array.isArray(account.identification_hashes)
        ? account.identification_hashes
            .map((hash) => normalizeText(hash, 255))
            .filter((hash): hash is string => Boolean(hash))
        : []
    const identificationHash = primaryHash ?? alternativeHashes[0] ?? externalAccountUid

    const iban = normalizeText(account.account_id?.iban, 64)

    return {
        externalAccountUid,
        identificationHash,
        // L'IBAN est chiffré avant persistance : jamais de valeur en clair en base.
        iban: iban ? encryptText(iban) : null,
        name: normalizeText(account.name, 255),
        currency: normalizeText(account.currency, 3)?.toUpperCase() ?? null
    }
}

const normalizeAccounts = (value: unknown): NormalizedBankAccount[] => {
    if (!Array.isArray(value)) return []

    const byUid = new Map<string, NormalizedBankAccount>()

    for (const entry of value) {
        const account = normalizeAccount(entry)
        if (account && !byUid.has(account.externalAccountUid)) {
            byUid.set(account.externalAccountUid, account)
        }
    }

    return [...byUid.values()]
}

const parseAccessValidUntil = (value: unknown): Date => {
    const raw = typeof value === 'string' ? value.trim() : ''
    const date = raw ? new Date(raw) : new Date(Number.NaN)

    if (Number.isNaN(date.getTime())) {
        throw bankError('EB_UNKNOWN')
    }

    return date
}

/**
 * Démarre une autorisation PSD2 pour une connexion déjà validée.
 *
 * Le state est généré ici, envoyé à Enable Banking et stocké uniquement sous
 * forme de hash. La demande d'autorisation est supprimée si l'appel échoue :
 * aucun state orphelin ne doit rester consommable.
 */
const beginBankAuthorization = async (
    userId: string,
    connection: BankConnection,
    input: StartBankAuthorizationInput,
    deps: BankConsentDeps
): Promise<StartBankAuthorizationResult> => {
    const aspspName = input.aspspName.trim()
    const aspspCountry = input.aspspCountry.trim().toUpperCase()

    if (!aspspName || aspspName.length > 255 || !/^[A-Z]{2}$/.test(aspspCountry)) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const now = deps.now ?? new Date()
    const expiresAt = new Date(now.getTime() + BANK_AUTH_STATE_TTL_MINUTES * 60_000)
    const state = generateBankAuthState()
    const stateHash = hashBankAuthState(state)

    // Nettoyage opportuniste : une demande expirée depuis plus de 24 h n'a
    // plus aucune utilité et ne doit pas s'accumuler indéfiniment.
    await db.delete(bankAuthRequests).where(and(
        eq(bankAuthRequests.userId, userId),
        lt(bankAuthRequests.expiresAt, new Date(now.getTime() - DAY_MS))
    ))

    const [authRequest] = await db.insert(bankAuthRequests).values({
        userId,
        connectionId: connection.id,
        stateHash,
        aspspName,
        aspspCountry,
        expiresAt
    }).returning()

    if (!authRequest) {
        throw bankError('EB_UNKNOWN')
    }

    let privateKeyPem: string
    try {
        privateKeyPem = decryptEnableBankingPrivateKey(connection.encryptedPrivateKey)
    } catch (error) {
        await db.delete(bankAuthRequests).where(and(
            eq(bankAuthRequests.id, authRequest.id),
            eq(bankAuthRequests.userId, userId),
            isNull(bankAuthRequests.consumedAt)
        ))

        throw error
    }

    const createClient = deps.createClient ?? createEnableBankingClient
    const client = createClient({
        appId: connection.appId,
        privateKeyPem,
        psu: input.psu,
        fetchImpl: deps.fetchImpl,
        baseUrl: deps.baseUrl
    })

    try {
        const response = await client.post<EnableBankingAuthResponse>('/auth', {
            access: {
                valid_until: new Date(now.getTime() + BANK_CONSENT_VALIDITY_DAYS * DAY_MS).toISOString()
            },
            aspsp: { name: aspspName, country: aspspCountry },
            state,
            redirect_url: connection.redirectUrl,
            psu_type: input.psuType ?? 'personal',
            language: 'fr'
        })

        return {
            url: parseBankAuthorizationUrl(response?.url),
            expiresAt,
            authorizationId: normalizeText(response?.authorization_id, 255)
        }
    } catch (error) {
        // L'appel a échoué : le state ne doit pas rester utilisable.
        await db.delete(bankAuthRequests).where(and(
            eq(bankAuthRequests.id, authRequest.id),
            eq(bankAuthRequests.userId, userId),
            isNull(bankAuthRequests.consumedAt)
        )).catch(() => undefined)

        throw error
    }
}

/**
 * Démarre une autorisation PSD2 initiale.
 *
 * La connexion doit être vérifiée (`active`) : une connexion expirée passe par
 * `reconnectBankAuthorization`.
 */
export const startBankAuthorization = async (
    userId: string,
    input: StartBankAuthorizationInput,
    deps: BankConsentDeps = {}
): Promise<StartBankAuthorizationResult> => {
    const connection = await getBankConnection(userId)

    if (!connection) {
        throw bankError('BANK_NOT_CONFIGURED')
    }

    if (connection.status !== 'active') {
        throw bankError('BANK_NOT_VERIFIED')
    }

    return beginBankAuthorization(userId, connection, input, deps)
}

/**
 * Relance le consentement sur une connexion existante.
 *
 * Le consentement PSD2 expire (souvent 90 ou 180 jours) : on réutilise la
 * banque de la dernière session et on génère une nouvelle demande
 * d'autorisation. Au callback, les comptes sont remappés sur
 * `identificationHash`, ce qui préserve le rattachement AirGap et évite tout
 * doublon.
 */
export const reconnectBankAuthorization = async (
    userId: string,
    input: Pick<StartBankAuthorizationInput, 'psu'> = {},
    deps: BankConsentDeps = {}
): Promise<StartBankAuthorizationResult> => {
    const connection = await getBankConnection(userId)

    if (!connection) {
        throw bankError('BANK_NOT_CONFIGURED')
    }

    if (connection.status !== 'active' && connection.status !== 'expired') {
        throw bankError('BANK_NOT_VERIFIED')
    }

    const [session] = await db.select()
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connection.id)
        ))
        .orderBy(desc(bankSessions.createdAt))
        .limit(1)

    if (!session) {
        throw bankError('BANK_NOT_CONFIGURED')
    }

    return beginBankAuthorization(userId, connection, {
        aspspName: session.aspspName,
        aspspCountry: session.aspspCountry,
        psu: input.psu
    }, deps)
}

/**
 * Termine une autorisation PSD2 au retour de la banque.
 *
 * Le state est consommé atomiquement (hash, utilisateur, expiration, usage
 * unique) avant tout appel réseau. Les comptes sont upsertés sur
 * `identificationHash` : une reconnexion ne crée pas de doublon et préserve
 * le rattachement AirGap existant.
 */
export const completeBankAuthorization = async (
    userId: string,
    input: CompleteBankAuthorizationInput,
    deps: BankConsentDeps = {}
): Promise<CompleteBankAuthorizationResult> => {
    const state = firstQueryValue(input.state)

    if (!isValidBankAuthState(state)) {
        throw bankError('BANK_CONSENT_INVALID_STATE')
    }

    const now = deps.now ?? new Date()
    const stateHash = hashBankAuthState(state)

    // UPDATE conditionnel atomique : un seul callback peut consommer le state.
    const [authRequest] = await db.update(bankAuthRequests)
        .set({ consumedAt: now })
        .where(and(
            eq(bankAuthRequests.stateHash, stateHash),
            eq(bankAuthRequests.userId, userId),
            isNull(bankAuthRequests.consumedAt),
            gt(bankAuthRequests.expiresAt, now)
        ))
        .returning()

    if (!authRequest) {
        throw bankError('BANK_CONSENT_INVALID_STATE')
    }

    const callbackError = firstQueryValue(input.error)
    if (callbackError) {
        const code = mapBankCallbackError(callbackError, firstQueryValue(input.errorDescription)) ?? 'EB_UNKNOWN'
        throw bankError(code)
    }

    const code = firstQueryValue(input.code)
    if (!code) {
        throw bankError('BANK_CONSENT_INVALID')
    }

    const connection = await getBankConnection(userId)
    if (!connection || connection.id !== authRequest.connectionId) {
        throw bankError('BANK_NOT_CONFIGURED')
    }

    const privateKeyPem = decryptEnableBankingPrivateKey(connection.encryptedPrivateKey)
    const createClient = deps.createClient ?? createEnableBankingClient
    const client = createClient({
        appId: connection.appId,
        privateKeyPem,
        psu: input.psu,
        fetchImpl: deps.fetchImpl,
        baseUrl: deps.baseUrl
    })

    const session = await client.post<EnableBankingSessionResponse>('/sessions', { code })
    const externalSessionId = normalizeText(session?.session_id, 255)

    if (!externalSessionId) {
        throw bankError('EB_UNKNOWN')
    }

    const accessValidUntil = parseAccessValidUntil(session?.access?.valid_until)
    const accounts = normalizeAccounts(session?.accounts)
    const aspspName = normalizeText(session?.aspsp?.name, 255) ?? authRequest.aspspName
    const aspspCountry = normalizeText(session?.aspsp?.country, 2)?.toUpperCase()
        ?? authRequest.aspspCountry

    const result = await db.transaction(async (tx) => {
        const [savedSession] = await tx.insert(bankSessions).values({
            userId,
            connectionId: connection.id,
            externalSessionId,
            aspspName,
            aspspCountry,
            accessValidUntil,
            status: 'AUTHORIZED',
            updatedAt: now
        }).onConflictDoUpdate({
            target: [bankSessions.connectionId, bankSessions.externalSessionId],
            set: {
                aspspName,
                aspspCountry,
                accessValidUntil,
                status: 'AUTHORIZED',
                updatedAt: now
            }
        }).returning()

        if (!savedSession) {
            throw bankError('EB_UNKNOWN')
        }

        for (const account of accounts) {
            await tx.insert(bankAccounts).values({
                userId,
                connectionId: connection.id,
                bankSessionId: savedSession.id,
                externalAccountUid: account.externalAccountUid,
                identificationHash: account.identificationHash,
                iban: account.iban,
                name: account.name,
                currency: account.currency,
                status: 'pending'
            }).onConflictDoUpdate({
                target: [bankAccounts.connectionId, bankAccounts.identificationHash],
                set: {
                    bankSessionId: savedSession.id,
                    externalAccountUid: account.externalAccountUid,
                    iban: account.iban,
                    name: account.name,
                    currency: account.currency,
                    updatedAt: now
                }
            })
        }

        await tx.update(bankConnections)
            .set({ status: 'active', updatedAt: now })
            .where(and(
                eq(bankConnections.id, connection.id),
                eq(bankConnections.userId, userId)
            ))

        return {
            sessionId: savedSession.id,
            externalSessionId,
            accountsCount: accounts.length
        }
    })

    return result
}
