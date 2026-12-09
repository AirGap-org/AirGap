import {
    getBankConsentStatus,
    type BankConsentStatus
} from '~~/shared/bank'

/**
 * Helpers d'affichage de la connexion bancaire.
 *
 * Fonctions pures, sans dépendance au DOM ni au réseau : elles alimentent la
 * carte Paramètres, la carte de la page Comptes et le bandeau d'expiration.
 */

/** Connexion telle que sérialisée par `/api/bank/enablebanking/status`. */
export type BankStatusConnection = {
    id: string
    appId: string
    environment: string
    appName: string | null
    status: string
    redirectUrl: string
    keyFingerprint: string
    certificatePem: string | null
    verifiedAt: string | null
    createdAt: string
    updatedAt: string
}

/** Réponse du statut bancaire consommée par l'UI (dates en ISO). */
export type BankStatusPayload = {
    enabled: boolean
    configured: boolean
    connection: BankStatusConnection | null
    accountsCount: number
    lastSyncAt: string | null
    consentValidUntil: string | null
    consentStatus: BankConsentStatus | null
    bankName: string | null
    limits: {
        syncMinIntervalHours: number
        syncMaxPerDay: number
    }
}

export type BankTone = 'neutral' | 'positive' | 'warning' | 'negative' | 'primary'

export type BankBadge = {
    label: string
    tone: BankTone
}

const CONNECTION_BADGES: Record<string, BankBadge> = {
    active: { label: 'Connectée', tone: 'positive' },
    pending: { label: 'À terminer', tone: 'warning' },
    expired: { label: 'Expirée', tone: 'negative' },
    revoked: { label: 'Déconnectée', tone: 'neutral' },
    error: { label: 'Erreur', tone: 'negative' }
}

/** Libellé et couleur du badge d'état d'une connexion. */
export const getBankConnectionBadge = (status: string | null | undefined): BankBadge =>
    (status ? CONNECTION_BADGES[status] : undefined) ?? { label: 'Inconnue', tone: 'neutral' }

const toDate = (value: Date | string | null | undefined): Date | null => {
    if (!value) return null

    const date = value instanceof Date ? value : new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
}

const pluralizeDays = (days: number): string => days > 1 ? `${days} jours` : '1 jour'

/** Nombre de jours entiers restants avant une date (0 si déjà passée). */
export const getBankDaysUntil = (
    value: Date | string | null | undefined,
    now: Date = new Date()
): number | null => {
    const date = toDate(value)
    if (!date) return null

    const remaining = date.getTime() - now.getTime()
    if (remaining <= 0) return 0

    return Math.ceil(remaining / (24 * 60 * 60 * 1000))
}

/** Date lisible en français, sans dépendre de la locale du navigateur. */
export const formatBankDate = (value: Date | string | null | undefined): string => {
    const date = toDate(value)
    if (!date) return ''

    return new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    }).format(date)
}

/** Dernière synchronisation en temps relatif, avec repli sur la date absolue. */
export const formatBankLastSync = (
    value: Date | string | null | undefined,
    now: Date = new Date()
): string => {
    const date = toDate(value)
    if (!date) return 'Jamais synchronisé'

    const elapsedMs = now.getTime() - date.getTime()
    if (elapsedMs < 60 * 1000) return 'À l’instant'

    const minutes = Math.floor(elapsedMs / (60 * 1000))
    if (minutes < 60) return `Il y a ${minutes} min`

    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `Il y a ${hours} h`

    const days = Math.floor(hours / 24)
    if (days < 30) return `Il y a ${pluralizeDays(days)}`

    return formatBankDate(date)
}

/** Libellé de la date d'expiration du consentement PSD2. */
export const formatBankConsent = (value: Date | string | null | undefined): string => {
    const date = toDate(value)
    if (!date) return 'Aucune expiration connue'

    return `Valable jusqu’au ${formatBankDate(date)}`
}

export type BankExpirationNotice = {
    tone: 'warning' | 'negative'
    title: string
    message: string
    actionLabel: string
}

/**
 * Bandeau affiché quand le consentement expire bientôt ou a expiré.
 *
 * Retourne `null` quand tout va bien, pour ne pas encombrer la carte.
 */
export const getBankExpirationNotice = (
    status: BankConsentStatus | null | undefined,
    validUntil: Date | string | null | undefined,
    now: Date = new Date()
): BankExpirationNotice | null => {
    const effectiveStatus = status ?? getBankConsentStatus(validUntil, now)
    if (!effectiveStatus || effectiveStatus === 'ok') return null

    if (effectiveStatus === 'expired') {
        return {
            tone: 'negative',
            title: 'Consentement expiré',
            message: 'La synchronisation est à l’arrêt. Reconnectez votre banque pour la reprendre.',
            actionLabel: 'Reconnecter'
        }
    }

    const days = getBankDaysUntil(validUntil, now) ?? 0
    const delay = days <= 1 ? 'moins d’un jour' : pluralizeDays(days)

    return {
        tone: 'warning',
        title: `Consentement à renouveler dans ${delay}`,
        message: 'Reconnectez votre banque pour éviter une interruption de la synchronisation.',
        actionLabel: 'Reconnecter'
    }
}

/** Nom affiché : banque du consentement, sinon application Enable Banking. */
export const getBankDisplayName = (
    bankName: string | null | undefined,
    appName: string | null | undefined
): string => {
    const label = bankName?.trim() || appName?.trim()
    return label || 'Banque connectée'
}
