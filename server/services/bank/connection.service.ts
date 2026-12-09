import { and, desc, eq, gt, ne, sql } from 'drizzle-orm'
import { db } from '#server/db'
import {
    bankAccounts,
    bankConnections,
    bankSessions,
    type BankConnection,
    type BankConnectionStatus,
    type BankEnvironment
} from '~~/drizzle/schema'
import {
    EnableBankingError,
    createEnableBankingClient,
    decryptEnableBankingPrivateKey,
    encryptEnableBankingPrivateKey,
    generateEnableBankingCertificate,
    parseEnableBankingPrivateKey,
    type EnableBankingClient,
    type EnableBankingClientOptions,
    type EnableBankingErrorCode,
    type EnableBankingFetch,
    type EnableBankingPsu
} from '#server/utils/enableBanking'
import { bankError, toBankErrorPayload, type BankErrorCode, type BankErrorPayload } from '#server/utils/bankErrors'
import { getBankConsentStatus, type BankConsentStatus, type BankKeyMode } from '~~/shared/bank'

export interface EnableBankingApplication {
    name?: unknown
    environment?: unknown
    active?: unknown
    services?: unknown
    redirect_urls?: unknown
}

export type PublicBankApplication = {
    name: string
    environment: string | null
    active: boolean | null
    services: string[]
    redirectUrls: string[]
}

export type PublicBankConnection = {
    id: string
    appId: string
    environment: BankEnvironment
    appName: string | null
    status: BankConnectionStatus
    redirectUrl: string
    keyFingerprint: string
    /** Certificat public généré en mode assisté ; jamais la clé privée. */
    certificatePem: string | null
    verifiedAt: Date | null
    createdAt: Date
    updatedAt: Date
}

export type BankVerificationCheckId = 'key' | 'environment' | 'redirect' | 'active' | 'ais'

export type BankVerificationCheck = {
    id: BankVerificationCheckId
    label: string
    ok: boolean
    code?: BankErrorCode
    message?: string
    action?: string
}

export type BankVerificationResult = {
    ok: boolean
    checks: BankVerificationCheck[]
    application: PublicBankApplication | null
    redirectUrl: string
    error: BankErrorPayload | null
}

export type BankConnectionStatusPayload = {
    configured: boolean
    connection: PublicBankConnection | null
    accountsCount: number
    lastSyncAt: Date | null
    consentValidUntil: Date | null
    consentStatus: BankConsentStatus | null
    /** Banque du dernier consentement PSD2, pour la carte Paramètres. */
    bankName: string | null
}

type BankConnectionDeps = {
    generateCertificate?: typeof generateEnableBankingCertificate
}

export interface VerifyBankConnectionDeps {
    fetchImpl?: EnableBankingFetch
    createClient?: (options: EnableBankingClientOptions) => EnableBankingClient
    baseUrl?: string
}

const CHECK_LABELS: Record<BankVerificationCheckId, string> = {
    key: 'Clé privée lisible',
    environment: 'Environnement identique',
    redirect: 'URL de redirection autorisée',
    active: 'Application active',
    ais: 'Service AIS activé'
}

/** Projette une connexion en objet API : aucun secret ne doit en sortir. */
export const toPublicBankConnection = (connection: BankConnection): PublicBankConnection => ({
    id: connection.id,
    appId: connection.appId,
    environment: connection.environment,
    appName: connection.appName,
    status: connection.status,
    redirectUrl: connection.redirectUrl,
    keyFingerprint: connection.keyFingerprint,
    certificatePem: connection.certificatePem,
    verifiedAt: connection.verifiedAt,
    createdAt: connection.createdAt,
    updatedAt: connection.updatedAt
})

const toPublicApplication = (application: EnableBankingApplication | null): PublicBankApplication | null => {
    if (!application || typeof application !== 'object') return null

    return {
        name: typeof application.name === 'string' ? application.name : '',
        environment: typeof application.environment === 'string' ? application.environment : null,
        active: typeof application.active === 'boolean' ? application.active : null,
        services: Array.isArray(application.services)
            ? application.services.filter((service): service is string => typeof service === 'string')
            : [],
        redirectUrls: Array.isArray(application.redirect_urls)
            ? application.redirect_urls.filter((url): url is string => typeof url === 'string')
            : []
    }
}

const getErrorCheck = (checkId: BankVerificationCheckId, code: EnableBankingErrorCode): BankVerificationCheck => {
    const payload = toBankErrorPayload(new EnableBankingError(code))

    return {
        id: checkId,
        label: CHECK_LABELS[checkId],
        ok: false,
        code,
        message: payload.message,
        action: payload.action
    }
}

const getOkCheck = (checkId: BankVerificationCheckId): BankVerificationCheck => ({
    id: checkId,
    label: CHECK_LABELS[checkId],
    ok: true
})

const isUniqueViolation = (error: unknown): boolean => {
    const candidate = error as { code?: string, cause?: { code?: string } }
    return candidate?.code === '23505' || candidate?.cause?.code === '23505'
}

/** Dernière connexion bancaire de l'utilisateur (une seule en MVP). */
export const getBankConnection = async (userId: string): Promise<BankConnection | null> => {
    const [connection] = await db.select()
        .from(bankConnections)
        .where(eq(bankConnections.userId, userId))
        .orderBy(desc(bankConnections.createdAt))
        .limit(1)

    return connection ?? null
}

export type SaveBankCredentialsInput = {
    appId: string
    environment: BankEnvironment
    mode: BankKeyMode
    privateKeyPem?: string | null
    redirectUrl: string
}

export type SaveBankCredentialsResult = {
    connection: BankConnection
    certificatePem?: string
}

/**
 * Enregistre (ou remplace) l'application Enable Banking de l'utilisateur.
 *
 * Mode `assisted` : AirGap génère la paire RSA et le certificat, et ne renvoie
 * que le certificat public. Mode `expert` : l'utilisateur fournit sa clé privée.
 * Dans les deux cas, la clé privée est chiffrée avant persistance.
 */
export const saveBankCredentials = async (
    userId: string,
    input: SaveBankCredentialsInput,
    deps: BankConnectionDeps = {}
): Promise<SaveBankCredentialsResult> => {
    const existing = await getBankConnection(userId)

    if (existing) {
        const [activeSession] = await db.select({ id: bankSessions.id })
            .from(bankSessions)
            .where(and(
                eq(bankSessions.userId, userId),
                eq(bankSessions.connectionId, existing.id),
                eq(bankSessions.status, 'AUTHORIZED'),
                gt(bankSessions.accessValidUntil, new Date())
            ))
            .limit(1)

        if (activeSession) {
            throw bankError('BANK_CONNECTION_EXISTS')
        }
    }

    let privateKeyPem: string
    let keyFingerprint: string
    let certificatePem: string | undefined

    if (input.mode === 'assisted') {
        const generateCertificate = deps.generateCertificate ?? generateEnableBankingCertificate
        const generated = await generateCertificate({ commonName: `AirGap ${input.appId}` })
        privateKeyPem = generated.privateKeyPem
        keyFingerprint = generated.keyFingerprint
        certificatePem = generated.certificatePem
    } else {
        if (!input.privateKeyPem?.trim()) {
            throw new EnableBankingError('EB_KEY_INVALID')
        }

        const details = parseEnableBankingPrivateKey(input.privateKeyPem)
        privateKeyPem = details.privateKeyPem
        keyFingerprint = details.keyFingerprint
    }

    const encryptedPrivateKey = encryptEnableBankingPrivateKey(privateKeyPem)
    const now = new Date()

    try {
        if (existing) {
            const [updated] = await db.update(bankConnections)
                .set({
                    appId: input.appId,
                    environment: input.environment,
                    encryptedPrivateKey,
                    keyFingerprint,
                    redirectUrl: input.redirectUrl,
                    certificatePem: certificatePem ?? null,
                    status: 'pending',
                    appName: null,
                    verifiedAt: null,
                    updatedAt: now
                })
                .where(and(eq(bankConnections.id, existing.id), eq(bankConnections.userId, userId)))
                .returning()

            if (!updated) {
                throw bankError('BANK_NOT_CONFIGURED')
            }

            return { connection: updated, certificatePem }
        }

        const [created] = await db.insert(bankConnections).values({
            userId,
            provider: 'enablebanking',
            environment: input.environment,
            appId: input.appId,
            encryptedPrivateKey,
            keyFingerprint,
            redirectUrl: input.redirectUrl,
            certificatePem: certificatePem ?? null,
            status: 'pending'
        }).returning()

        if (!created) {
            throw bankError('BANK_NOT_CONFIGURED')
        }

        return { connection: created, certificatePem }
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw bankError('BANK_APP_ID_TAKEN')
        }

        throw error
    }
}

const buildVerificationChecks = (
    application: PublicBankApplication,
    connection: BankConnection
): BankVerificationCheck[] => {
    const checks: BankVerificationCheck[] = [getOkCheck('key')]

    checks.push(application.environment === connection.environment
        ? getOkCheck('environment')
        : getErrorCheck('environment', 'EB_ENV_MISMATCH'))

    checks.push(application.redirectUrls.includes(connection.redirectUrl)
        ? getOkCheck('redirect')
        : getErrorCheck('redirect', 'EB_REDIRECT_MISSING'))

    checks.push(application.active === true
        ? getOkCheck('active')
        : getErrorCheck('active', 'EB_APP_INACTIVE'))

    checks.push(application.services.includes('AIS')
        ? getOkCheck('ais')
        : getErrorCheck('ais', 'EB_AIS_MISSING'))

    return checks
}

const getFirstError = (checks: BankVerificationCheck[]): BankErrorPayload | null => {
    const failing = checks.find((check) => !check.ok && check.code)
    if (!failing?.code) return null

    return {
        code: failing.code,
        message: failing.message ?? '',
        action: failing.action ?? '',
        statusCode: 400
    }
}

/**
 * Vérifie l'application Enable Banking via GET /application.
 *
 * Le résultat contient toujours une checklist : l'UI peut afficher les cartes
 * de correction même quand un appel upstream échoue.
 */
export const verifyBankConnection = async (
    userId: string,
    psu: EnableBankingPsu = {},
    deps: VerifyBankConnectionDeps = {}
): Promise<BankVerificationResult> => {
    const connection = await getBankConnection(userId)

    if (!connection) {
        throw bankError('BANK_NOT_CONFIGURED')
    }

    let privateKeyPem: string

    try {
        privateKeyPem = decryptEnableBankingPrivateKey(connection.encryptedPrivateKey)
    } catch {
        await db.update(bankConnections)
            .set({ status: 'error', verifiedAt: new Date(), updatedAt: new Date() })
            .where(and(eq(bankConnections.id, connection.id), eq(bankConnections.userId, userId)))

        const check = getErrorCheck('key', 'EB_KEY_INVALID')

        return {
            ok: false,
            checks: [check],
            application: null,
            redirectUrl: connection.redirectUrl,
            error: getFirstError([check])
        }
    }

    const createClient = deps.createClient ?? createEnableBankingClient
    const client = createClient({
        appId: connection.appId,
        privateKeyPem,
        psu,
        fetchImpl: deps.fetchImpl,
        baseUrl: deps.baseUrl
    })

    let rawApplication: EnableBankingApplication
    try {
        rawApplication = await client.get<EnableBankingApplication>('/application')
    } catch (error) {
        const payload = toBankErrorPayload(error)
        const keyCheck = payload.code === 'EB_KEY_INVALID'
            ? getErrorCheck('key', payload.code)
            : getOkCheck('key')

        await db.update(bankConnections)
            .set({ status: 'error', verifiedAt: new Date(), updatedAt: new Date() })
            .where(and(eq(bankConnections.id, connection.id), eq(bankConnections.userId, userId)))

        return {
            ok: false,
            checks: [keyCheck],
            application: null,
            redirectUrl: connection.redirectUrl,
            error: payload
        }
    }

    const application = toPublicApplication(rawApplication)
    const checks = application
        ? buildVerificationChecks(application, connection)
        : [getOkCheck('key')]
    const ok = checks.every((check) => check.ok)
    const now = new Date()

    await db.update(bankConnections)
        .set({
            status: ok ? 'active' : 'error',
            appName: application?.name?.slice(0, 255) || connection.appName,
            verifiedAt: now,
            updatedAt: now
        })
        .where(and(eq(bankConnections.id, connection.id), eq(bankConnections.userId, userId)))

    return {
        ok,
        checks,
        application,
        redirectUrl: connection.redirectUrl,
        error: ok ? null : getFirstError(checks)
    }
}

/** Statut de la connexion pour l'écran Paramètres et le wizard. */
export const getBankStatus = async (userId: string): Promise<BankConnectionStatusPayload> => {
    const connection = await getBankConnection(userId)

    if (!connection) {
        return {
            configured: false,
            connection: null,
            accountsCount: 0,
            lastSyncAt: null,
            consentValidUntil: null,
            consentStatus: null,
            bankName: null
        }
    }

    const [accountCount] = await db.select({ count: sql<number>`count(*)::int` })
        .from(bankAccounts)
        .where(and(eq(bankAccounts.userId, userId), eq(bankAccounts.connectionId, connection.id)))

    const [syncAggregate] = await db.select({
        lastSyncAt: sql<Date | null>`max(${bankSessions.lastSyncedAt})`
    })
        .from(bankSessions)
        .where(and(eq(bankSessions.userId, userId), eq(bankSessions.connectionId, connection.id)))

    const [consentAggregate] = await db.select({
        // On retient l'expiration la plus lointaine. Les sessions expirées
        // restent incluses pour exposer l'état `expired` à l'interface au lieu
        // d'un `null` ambigu.
        validUntil: sql<Date | null>`max(${bankSessions.accessValidUntil})`
    })
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connection.id),
            ne(bankSessions.status, 'REVOKED')
        ))

    const consentValidUntil = consentAggregate?.validUntil
        ? new Date(consentAggregate.validUntil)
        : null

    const [latestSession] = await db.select({ aspspName: bankSessions.aspspName })
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connection.id),
            ne(bankSessions.status, 'REVOKED')
        ))
        .orderBy(desc(bankSessions.accessValidUntil))
        .limit(1)

    return {
        configured: true,
        connection: toPublicBankConnection(connection),
        accountsCount: Number(accountCount?.count ?? 0),
        lastSyncAt: syncAggregate?.lastSyncAt ? new Date(syncAggregate.lastSyncAt) : null,
        consentValidUntil,
        consentStatus: getBankConsentStatus(consentValidUntil),
        bankName: latestSession?.aspspName ?? null
    }
}
