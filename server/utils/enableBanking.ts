import crypto from 'node:crypto'
import { SignJWT, importPKCS8 } from 'jose'
import * as x509 from '@peculiar/x509'
import { decryptText, encryptText } from './crypto'

/**
 * Socle technique Enable Banking.
 *
 * Ce module ne fait aucun accès base ni réseau implicite : il fournit les
 * primitives réutilisées par les routes (credentials, consentement) et par le
 * service de synchronisation.
 */

export const ENABLE_BANKING_API_BASE_URL = 'https://api.enablebanking.com'
export const ENABLE_BANKING_JWT_TTL_SECONDS = 3600
export const ENABLE_BANKING_JWT_ISSUER = 'enablebanking.com'
export const ENABLE_BANKING_JWT_AUDIENCE = 'api.enablebanking.com'
export const ENABLE_BANKING_TIMEOUT_MS = 30_000
export const ENABLE_BANKING_MAX_ATTEMPTS = 3
export const ENABLE_BANKING_MIN_RSA_BITS = 2048
export const ENABLE_BANKING_GENERATED_RSA_BITS = 4096
export const ENABLE_BANKING_CERTIFICATE_VALIDITY_DAYS = 365
export const ENABLE_BANKING_MAX_RETRY_DELAY_MS = 10_000

/** Codes d'erreur exposés aux routes et à l'interface. */
export const ENABLE_BANKING_ERROR_CODES = [
    'EB_KEY_INVALID',
    'EB_APP_INACTIVE',
    'EB_AIS_MISSING',
    'EB_REDIRECT_MISSING',
    'EB_ENV_MISMATCH',
    'EB_NO_ACCOUNTS',
    'EB_CONSENT_EXPIRED',
    'EB_RATE_LIMITED',
    'EB_BANK_ERROR',
    'EB_NETWORK',
    'EB_UNKNOWN'
] as const

export type EnableBankingErrorCode = typeof ENABLE_BANKING_ERROR_CODES[number]

/** Messages utilisateur en français, affichés tels quels dans l'interface. */
export const ENABLE_BANKING_ERROR_MESSAGES: Record<EnableBankingErrorCode, string> = {
    EB_KEY_INVALID: "La clé privée Enable Banking est invalide ou trop faible. Utilisez une clé RSA d'au moins 2048 bits.",
    EB_APP_INACTIVE: "L'application Enable Banking n'est pas active. Vérifiez son état dans la console Enable Banking.",
    EB_AIS_MISSING: "Le service AIS (accès aux comptes) n'est pas activé sur votre application Enable Banking.",
    EB_REDIRECT_MISSING: "L'URL de redirection n'est pas autorisée par votre application Enable Banking. Ajoutez-la dans la console.",
    EB_ENV_MISMATCH: "L'application Enable Banking n'est pas configurée pour cet environnement (Sandbox ou Production).",
    EB_NO_ACCOUNTS: "Aucun compte n'a été partagé. Relancez la connexion et sélectionnez au moins un compte.",
    EB_CONSENT_EXPIRED: 'Le consentement bancaire a expiré. Reconnectez votre banque pour reprendre la synchronisation.',
    EB_RATE_LIMITED: 'Enable Banking limite temporairement les requêtes. Réessayez dans quelques minutes.',
    EB_BANK_ERROR: 'Votre banque a renvoyé une erreur. Réessayez plus tard.',
    EB_NETWORK: 'Impossible de joindre Enable Banking. Vérifiez votre connexion puis réessayez.',
    EB_UNKNOWN: 'Une erreur inattendue est survenue avec Enable Banking.'
}

/** Action concrète proposée à l'utilisateur pour corriger chaque erreur. */
export const ENABLE_BANKING_ERROR_ACTIONS: Record<EnableBankingErrorCode, string> = {
    EB_KEY_INVALID: "Vérifiez la clé privée collée : bloc BEGIN/END complet, RSA d'au moins 2048 bits.",
    EB_APP_INACTIVE: "Activez l'application dans la console Enable Banking, puis relancez la vérification.",
    EB_AIS_MISSING: "Activez le service AIS dans la console Enable Banking, puis relancez la vérification.",
    EB_REDIRECT_MISSING: "Ajoutez exactement l'URL de redirection affichée dans les redirect_urls de votre application Enable Banking.",
    EB_ENV_MISMATCH: "Sélectionnez le même environnement (Sandbox ou Production) que votre application Enable Banking.",
    EB_NO_ACCOUNTS: 'Relancez la connexion et sélectionnez au moins un compte dans votre banque.',
    EB_CONSENT_EXPIRED: 'Reconnectez votre banque pour renouveler le consentement.',
    EB_RATE_LIMITED: 'Attendez quelques minutes avant de réessayer.',
    EB_BANK_ERROR: 'Réessayez plus tard ; si le problème persiste, contactez votre banque.',
    EB_NETWORK: "Vérifiez que le serveur peut joindre api.enablebanking.com, puis réessayez.",
    EB_UNKNOWN: 'Copiez le diagnostic et contactez le support.'
}

/** Statut HTTP à renvoyer par les routes AirGap pour chaque code. */
export const ENABLE_BANKING_ERROR_STATUS: Record<EnableBankingErrorCode, number> = {
    EB_KEY_INVALID: 400,
    EB_APP_INACTIVE: 400,
    EB_AIS_MISSING: 400,
    EB_REDIRECT_MISSING: 400,
    EB_ENV_MISMATCH: 400,
    EB_NO_ACCOUNTS: 400,
    EB_CONSENT_EXPIRED: 409,
    EB_RATE_LIMITED: 429,
    EB_BANK_ERROR: 502,
    EB_NETWORK: 504,
    EB_UNKNOWN: 500
}

/** Erreur typée : aucun secret ne doit être ajouté au message. */
export class EnableBankingError extends Error {
    readonly code: EnableBankingErrorCode
    readonly statusCode: number
    readonly upstreamStatus?: number
    readonly upstreamCode?: string
    readonly retryAfterSeconds?: number

    constructor(code: EnableBankingErrorCode, options: {
        cause?: unknown
        upstreamStatus?: number
        upstreamCode?: string
        retryAfterSeconds?: number
    } = {}) {
        super(ENABLE_BANKING_ERROR_MESSAGES[code], { cause: options.cause })
        this.name = 'EnableBankingError'
        this.code = code
        this.statusCode = ENABLE_BANKING_ERROR_STATUS[code]
        this.upstreamStatus = options.upstreamStatus
        this.upstreamCode = options.upstreamCode
        this.retryAfterSeconds = options.retryAfterSeconds
    }
}

export const isEnableBankingError = (error: unknown): error is EnableBankingError =>
    error instanceof EnableBankingError

export const getEnableBankingUserMessage = (code: EnableBankingErrorCode): string =>
    ENABLE_BANKING_ERROR_MESSAGES[code]

/**
 * Codes métier renvoyés par Enable Banking (`error` dans le corps JSON).
 * Ils priment sur le statut HTTP, qui n'est pas toujours discriminant.
 */
const UPSTREAM_ERROR_CODES: Record<string, EnableBankingErrorCode> = {
    ACCESS_DENIED: 'EB_APP_INACTIVE',
    UNAUTHORIZED_ACCESS: 'EB_KEY_INVALID',
    AUTHORIZATION_NOT_PROVIDED: 'EB_KEY_INVALID',
    WRONG_CREDENTIALS_PROVIDED: 'EB_KEY_INVALID',
    REDIRECT_URI_NOT_ALLOWED: 'EB_REDIRECT_MISSING',
    WEBHOOK_URI_NOT_ALLOWED: 'EB_REDIRECT_MISSING',
    INVALID_HOST: 'EB_ENV_MISMATCH',
    NO_ACCOUNTS_ADDED: 'EB_NO_ACCOUNTS',
    EXPIRED_SESSION: 'EB_CONSENT_EXPIRED',
    REVOKED_SESSION: 'EB_CONSENT_EXPIRED',
    CLOSED_SESSION: 'EB_CONSENT_EXPIRED',
    EXPIRED_AUTHORIZATION_CODE: 'EB_CONSENT_EXPIRED',
    ASPSP_RATE_LIMIT_EXCEEDED: 'EB_RATE_LIMITED',
    ASPSP_ERROR: 'EB_BANK_ERROR',
    ASPSP_TIMEOUT: 'EB_BANK_ERROR',
    ASPSP_ACCOUNT_NOT_ACCESSIBLE: 'EB_BANK_ERROR',
    ASPSP_PSU_ACTION_REQUIRED: 'EB_BANK_ERROR',
    ASPSP_PAYMENT_NOT_ACCESSIBLE: 'EB_BANK_ERROR'
}

const statusToErrorCode = (status: number): EnableBankingErrorCode => {
    if (status === 401) return 'EB_KEY_INVALID'
    if (status === 403) return 'EB_APP_INACTIVE'
    if (status === 429) return 'EB_RATE_LIMITED'
    if (status >= 500) return 'EB_BANK_ERROR'
    if (status >= 400) return 'EB_BANK_ERROR'

    return 'EB_UNKNOWN'
}

const extractUpstreamCode = (payload: unknown): string | undefined => {
    if (!payload || typeof payload !== 'object') return undefined

    const candidate = (payload as { error?: unknown, code?: unknown }).error
        ?? (payload as { code?: unknown }).code

    return typeof candidate === 'string' && candidate.trim() ? candidate.trim().toUpperCase() : undefined
}

/** Convertit une réponse HTTP Enable Banking en erreur typée. */
export const mapEnableBankingHttpError = (
    status: number,
    payload?: unknown,
    retryAfterSeconds?: number
): EnableBankingError => {
    const upstreamCode = extractUpstreamCode(payload)
    const code = (upstreamCode && UPSTREAM_ERROR_CODES[upstreamCode]) || statusToErrorCode(status)

    return new EnableBankingError(code, {
        upstreamStatus: status,
        upstreamCode,
        retryAfterSeconds
    })
}

/** Convertit une erreur réseau ou inconnue en erreur typée. */
export const normalizeEnableBankingError = (error: unknown): EnableBankingError => {
    if (isEnableBankingError(error)) return error

    const isNetworkError = error instanceof TypeError
        || (error instanceof Error && error.name === 'AbortError')

    return new EnableBankingError(isNetworkError ? 'EB_NETWORK' : 'EB_UNKNOWN', { cause: error })
}

/** Analyse l'en-tête Retry-After (secondes ou date HTTP). */
export const parseEnableBankingRetryAfter = (
    value: string | null | undefined,
    nowMs: number = Date.now()
): number | undefined => {
    if (!value) return undefined

    const trimmed = value.trim()
    if (!trimmed) return undefined

    if (/^\d+$/.test(trimmed)) {
        const seconds = Number(trimmed)
        return Number.isFinite(seconds) ? seconds : undefined
    }

    const date = Date.parse(trimmed)
    if (Number.isNaN(date)) return undefined

    return Math.max(0, Math.ceil((date - nowMs) / 1000))
}

const toPem = (label: string, der: Buffer): string => {
    const base64 = der.toString('base64').match(/.{1,64}/g)?.join('\n') ?? ''

    return `-----BEGIN ${label}-----\n${base64}\n-----END ${label}-----\n`
}

export interface EnableBankingKeyDetails {
    /** Clé normalisée en PKCS#8, prête pour `jose`. */
    privateKeyPem: string
    /** Clé publique SPKI dérivée, exportable sans risque. */
    publicKeyPem: string
    /** SHA-256 hexadécimal de la SPKI DER (64 caractères). */
    keyFingerprint: string
    modulusLength: number
}

const REJECTED_PEM_LABELS = [
    'CERTIFICATE',
    'PUBLIC KEY',
    'RSA PUBLIC KEY',
    'ENCRYPTED PRIVATE KEY',
    'EC PRIVATE KEY',
    'OPENSSH PRIVATE KEY'
]

const pointerMatchesPemLabel = (pem: string, label: string): boolean =>
    pem.includes(`-----BEGIN ${label}-----`)

const fingerprintSpki = (spkiDer: Buffer): string =>
    crypto.createHash('sha256').update(spkiDer).digest('hex')

/**
 * Valide une clé privée RSA et la normalise.
 *
 * Refuse un certificat, une clé publique, une clé EC, un PEM chiffré, un PEM
 * malformé et une clé de moins de 2048 bits.
 */
export const parseEnableBankingPrivateKey = (pem: string): EnableBankingKeyDetails => {
    if (typeof pem !== 'string' || !pem.trim()) {
        throw new EnableBankingError('EB_KEY_INVALID')
    }

    const normalizedPem = pem.trim()

    if (REJECTED_PEM_LABELS.some((label) => pointerMatchesPemLabel(normalizedPem, label))) {
        throw new EnableBankingError('EB_KEY_INVALID')
    }

    // Ancien format OpenSSL chiffré (pas de bloc ENCRYPTED PRIVATE KEY).
    if (/Proc-Type:\s*4,\s*ENCRYPTED/i.test(normalizedPem) || /DEK-Info:/i.test(normalizedPem)) {
        throw new EnableBankingError('EB_KEY_INVALID')
    }

    let key: crypto.KeyObject
    try {
        key = crypto.createPrivateKey(normalizedPem)
    } catch (error) {
        throw new EnableBankingError('EB_KEY_INVALID', { cause: error })
    }

    if (key.asymmetricKeyType !== 'rsa') {
        throw new EnableBankingError('EB_KEY_INVALID')
    }

    const modulusLength = key.asymmetricKeyDetails?.modulusLength ?? 0
    if (modulusLength < ENABLE_BANKING_MIN_RSA_BITS) {
        throw new EnableBankingError('EB_KEY_INVALID')
    }

    const privateKeyPem = key.export({ type: 'pkcs8', format: 'pem' }).toString()
    const publicKey = crypto.createPublicKey(key)
    const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
    const spkiDer = publicKey.export({ type: 'spki', format: 'der' })

    return {
        privateKeyPem,
        publicKeyPem,
        keyFingerprint: fingerprintSpki(spkiDer),
        modulusLength
    }
}

/** Empreinte SHA-256 de la clé publique, stable quel que soit le format PEM. */
export const getEnableBankingKeyFingerprint = (pem: string): string => {
    try {
        const publicKey = crypto.createPublicKey(pem)
        const spkiDer = publicKey.export({ type: 'spki', format: 'der' })

        return fingerprintSpki(spkiDer)
    } catch (error) {
        throw new EnableBankingError('EB_KEY_INVALID', { cause: error })
    }
}

export interface EnableBankingJwtOptions {
    appId: string
    privateKeyPem: string
    /** Horodatage en millisecondes, injectable pour les tests. */
    now?: number
    ttlSeconds?: number
}

/** Signe un JWT RS256 conforme à l'API Enable Banking. */
export const signEnableBankingJwt = async (options: EnableBankingJwtOptions): Promise<string> => {
    const appId = options.appId?.trim()
    if (!appId) {
        throw new Error('App ID Enable Banking manquant')
    }

    const ttlSeconds = options.ttlSeconds ?? ENABLE_BANKING_JWT_TTL_SECONDS
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
        throw new Error('TTL JWT Enable Banking invalide')
    }

    const { privateKeyPem } = parseEnableBankingPrivateKey(options.privateKeyPem)
    const privateKey = await importPKCS8(privateKeyPem, 'RS256')
    const issuedAt = Math.floor((options.now ?? Date.now()) / 1000)

    return new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', typ: 'JWT', kid: appId })
        .setIssuer(ENABLE_BANKING_JWT_ISSUER)
        .setAudience(ENABLE_BANKING_JWT_AUDIENCE)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + ttlSeconds)
        .sign(privateKey)
}

export interface EnableBankingCertificate {
    /** Clé privée PKCS#8 : à chiffrer avant stockage, jamais exposée. */
    privateKeyPem: string
    /** Certificat X.509 auto-signé, export public destiné à Enable Banking. */
    certificatePem: string
    keyFingerprint: string
    modulusLength: number
}

export interface EnableBankingCertificateOptions {
    commonName?: string
    now?: Date
    validityDays?: number
}

/**
 * Génère une paire RSA 4096 et un certificat X.509 auto-signé de 365 jours.
 * La clé privée n'est jamais journalisée ni renvoyée par une route telle quelle.
 */
export const generateEnableBankingCertificate = async (
    options: EnableBankingCertificateOptions = {}
): Promise<EnableBankingCertificate> => {
    const commonName = (options.commonName ?? 'AirGap Enable Banking')
        .replace(/[,\r\n]/g, ' ')
        .trim() || 'AirGap Enable Banking'
    const validityDays = options.validityDays ?? ENABLE_BANKING_CERTIFICATE_VALIDITY_DAYS
    if (!Number.isFinite(validityDays) || validityDays <= 0) {
        throw new Error('Durée de validité du certificat invalide')
    }

    const now = options.now ?? new Date()
    const notBefore = new Date(now.getTime() - 5 * 60_000)
    const notAfter = new Date(now.getTime() + validityDays * 24 * 60 * 60_000)

    // Les types WebCrypto de `node:crypto` et du DOM diffèrent légèrement
    // (usages expérimentaux), mais l'implémentation sous-jacente est la même.
    x509.cryptoProvider.set(crypto.webcrypto as unknown as Crypto)

    const keys = await crypto.webcrypto.subtle.generateKey(
        {
            name: 'RSASSA-PKCS1-v1_5',
            modulusLength: ENABLE_BANKING_GENERATED_RSA_BITS,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: 'SHA-256'
        },
        true,
        ['sign', 'verify']
    ) as CryptoKeyPair

    const certificate = await x509.X509CertificateGenerator.createSelfSigned({
        serialNumber: crypto.randomBytes(16).toString('hex'),
        name: `CN=${commonName}`,
        notBefore,
        notAfter,
        keys,
        extensions: [
            new x509.BasicConstraintsExtension(false, undefined, true),
            new x509.KeyUsagesExtension(
                x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.keyEncipherment,
                true
            )
        ]
    })

    const privateKeyDer = Buffer.from(await crypto.webcrypto.subtle.exportKey('pkcs8', keys.privateKey))
    const publicKeyDer = Buffer.from(await crypto.webcrypto.subtle.exportKey('spki', keys.publicKey))

    return {
        privateKeyPem: toPem('PRIVATE KEY', privateKeyDer),
        certificatePem: certificate.toString('pem'),
        keyFingerprint: fingerprintSpki(publicKeyDer),
        modulusLength: ENABLE_BANKING_GENERATED_RSA_BITS
    }
}

/** Valide puis chiffre une clé privée avant persistance. */
export const encryptEnableBankingPrivateKey = (pem: string): string => {
    parseEnableBankingPrivateKey(pem)

    return encryptText(pem)
}

/** Déchiffre et revalide une clé stockée (détecte une clé corrompue). */
export const decryptEnableBankingPrivateKey = (encrypted: string): string => {
    const pem = decryptText(encrypted)
    parseEnableBankingPrivateKey(pem)

    return pem
}

export interface EnableBankingPsu {
    ip?: string
    userAgent?: string
}

export type EnableBankingQueryValue = string | number | boolean | null | undefined

export interface EnableBankingRetryOptions {
    maxAttempts?: number
    baseDelayMs?: number
    sleep?: (ms: number) => Promise<void>
}

export type EnableBankingFetch = (url: string, init?: RequestInit) => Promise<Response>

export interface EnableBankingClientOptions {
    appId: string
    privateKeyPem: string
    psu?: EnableBankingPsu
    baseUrl?: string
    fetchImpl?: EnableBankingFetch
    timeoutMs?: number
    retry?: EnableBankingRetryOptions
}

export interface EnableBankingClient {
    get<T = unknown>(path: string, query?: Record<string, EnableBankingQueryValue>): Promise<T>
    post<T = unknown>(path: string, body?: unknown): Promise<T>
    /** Révocation d'une session PSD2 (`DELETE /sessions/{id}`). */
    delete<T = unknown>(path: string): Promise<T>
}

const defaultSleep = (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms))

const buildUrl = (
    baseUrl: string,
    path: string,
    query?: Record<string, EnableBankingQueryValue>
): string => {
    const url = new URL(path.startsWith('/') ? path : `/${path}`, baseUrl)

    for (const [key, value] of Object.entries(query ?? {})) {
        if (value === undefined || value === null) continue
        url.searchParams.set(key, String(value))
    }

    return url.toString()
}

const buildHeaders = (
    token: string,
    hasBody: boolean,
    psu?: EnableBankingPsu
): Record<string, string> => {
    const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json'
    }

    if (hasBody) headers['Content-Type'] = 'application/json'
    if (psu?.ip) headers['PSU-IP-Address'] = psu.ip
    if (psu?.userAgent) headers['PSU-User-Agent'] = psu.userAgent

    return headers
}

const readJsonBody = async (response: Response): Promise<unknown> => {
    if (response.status === 204) return undefined

    const text = await response.text()
    if (!text) return undefined

    try {
        return JSON.parse(text)
    } catch (error) {
        throw new EnableBankingError('EB_UNKNOWN', { cause: error })
    }
}

const isRetryableStatus = (status: number): boolean =>
    status === 429 || status >= 500

const computeRetryDelay = (
    attempt: number,
    retryAfterSeconds: number | undefined,
    baseDelayMs: number
): number => {
    if (retryAfterSeconds !== undefined) {
        return Math.min(retryAfterSeconds * 1000, ENABLE_BANKING_MAX_RETRY_DELAY_MS)
    }

    return Math.min(baseDelayMs * 2 ** (attempt - 1), ENABLE_BANKING_MAX_RETRY_DELAY_MS)
}

/**
 * Client HTTP Enable Banking.
 *
 * - JWT signé à chaque appel ;
 * - timeout de 30 s par tentative ;
 * - retries uniquement sur GET, pour 429 et 5xx, avec backoff ;
 * - en-têtes PSU transmis tels quels ;
 * - aucun secret dans les erreurs ni dans les logs.
 */
export const createEnableBankingClient = (options: EnableBankingClientOptions): EnableBankingClient => {
    const appId = options.appId?.trim()
    if (!appId) {
        throw new Error('App ID Enable Banking manquant')
    }

    const { privateKeyPem } = parseEnableBankingPrivateKey(options.privateKeyPem)
    const baseUrl = options.baseUrl ?? ENABLE_BANKING_API_BASE_URL
    const fetchImpl: EnableBankingFetch = options.fetchImpl ?? ((url, init) => fetch(url, init))
    const timeoutMs = options.timeoutMs && options.timeoutMs > 0
        ? options.timeoutMs
        : ENABLE_BANKING_TIMEOUT_MS
    const maxAttempts = Math.max(1, options.retry?.maxAttempts ?? ENABLE_BANKING_MAX_ATTEMPTS)
    const baseDelayMs = Math.max(0, options.retry?.baseDelayMs ?? 500)
    const sleep = options.retry?.sleep ?? defaultSleep

    const request = async <T>(
        method: 'GET' | 'POST' | 'DELETE',
        path: string,
        requestOptions: {
            query?: Record<string, EnableBankingQueryValue>
            body?: unknown
        } = {}
    ): Promise<T> => {
        const token = await signEnableBankingJwt({ appId, privateKeyPem })
        const url = buildUrl(baseUrl, path, requestOptions.query)
        const hasBody = requestOptions.body !== undefined
        const headers = buildHeaders(token, hasBody, options.psu)
        const attempts = method === 'GET' ? maxAttempts : 1

        for (let attempt = 1; attempt <= attempts; attempt += 1) {
            let response: Response

            try {
                response = await fetchImpl(url, {
                    method,
                    headers,
                    body: hasBody ? JSON.stringify(requestOptions.body) : undefined,
                    signal: AbortSignal.timeout(timeoutMs)
                })
            } catch (error) {
                throw new EnableBankingError('EB_NETWORK', { cause: error })
            }

            if (response.ok) {
                return await readJsonBody(response) as T
            }

            const payload = await readJsonBody(response).catch(() => undefined)
            const retryAfterSeconds = parseEnableBankingRetryAfter(response.headers.get('retry-after'))
            const error = mapEnableBankingHttpError(response.status, payload, retryAfterSeconds)

            if (attempt < attempts && isRetryableStatus(response.status)) {
                await sleep(computeRetryDelay(attempt, retryAfterSeconds, baseDelayMs))
                continue
            }

            throw error
        }

        throw new EnableBankingError('EB_UNKNOWN')
    }

    return {
        get: <T = unknown>(path: string, query?: Record<string, EnableBankingQueryValue>) =>
            request<T>('GET', path, { query }),
        post: <T = unknown>(path: string, body?: unknown) =>
            request<T>('POST', path, { body }),
        delete: <T = unknown>(path: string) =>
            request<T>('DELETE', path)
    }
}
