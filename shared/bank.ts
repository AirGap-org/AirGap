/**
 * Constantes partagées de la connexion bancaire (Enable Banking).
 *
 * Ce fichier est importable côté client et serveur : il ne doit contenir
 * aucun secret, aucune dépendance Node et aucune donnée d'exploitation.
 */

export const BANK_ENVIRONMENTS = ['SANDBOX', 'PRODUCTION'] as const
export type BankEnvironment = typeof BANK_ENVIRONMENTS[number]

/** Mode de fourniture de la clé privée. */
export const BANK_KEY_MODES = ['assisted', 'expert'] as const
export type BankKeyMode = typeof BANK_KEY_MODES[number]

/** Longueur maximale de l'App ID Enable Banking (UUID). */
export const BANK_APP_ID_MAX_LENGTH = 255

/** Taille maximale d'un PEM collé par l'utilisateur (32 Ko). */
export const BANK_PRIVATE_KEY_MAX_BYTES = 32_768

/** Historique proposé à l'import, en jours. */
export const BANK_HISTORY_DAYS = [30, 90, 180] as const
export type BankHistoryDays = typeof BANK_HISTORY_DAYS[number]
export const BANK_DEFAULT_HISTORY_DAYS: BankHistoryDays = 90

/** Une synchronisation automatique au maximum toutes les 6 h. */
export const BANK_SYNC_MIN_INTERVAL_HOURS = 6
/** Quatre synchronisations manuelles par compte et par jour. */
export const BANK_SYNC_MAX_PER_DAY = 4
/** Origine d'une synchronisation, conservée dans bankSyncRuns. */
export const BANK_SYNC_TRIGGERS = ['manual', 'auto'] as const
export type BankSyncTrigger = typeof BANK_SYNC_TRIGGERS[number]
/** Devise prise en charge par le MVP de la connexion bancaire. */
export const BANK_SYNC_CURRENCY = 'EUR'
/** Bandeau affiché 7 jours avant l'expiration du consentement. */
export const BANK_EXPIRATION_WARNING_DAYS = 7

/** Pays proposés dans le sélecteur de banque (zone SEPA principale). */
export const BANK_COUNTRIES = [
    'FR',
    'BE',
    'DE',
    'ES',
    'IT',
    'LU',
    'NL',
    'PT',
    'IE',
    'AT',
    'FI'
] as const
export type BankCountry = typeof BANK_COUNTRIES[number]
export const BANK_DEFAULT_COUNTRY: BankCountry = 'FR'

/** Longueur maximale de la recherche de banque. */
export const BANK_ASPSP_SEARCH_MAX_LENGTH = 80
/** Cache mémoire de la liste des banques : la liste change rarement. */
export const BANK_ASPSP_CACHE_TTL_MS = 60 * 60 * 1000
/** Dix appels de liste par fenêtre de rate-limit. */
export const BANK_ASPSP_RATE_LIMIT = 10

/**
 * Banques mises en avant quand elles existent dans le pays sélectionné.
 * La comparaison est insensible à la casse et aux accents.
 */
export const BANK_POPULAR_BANKS = [
    'BNP Paribas',
    'Crédit Agricole',
    'Société Générale',
    'La Banque Postale',
    'BoursoBank',
    'Revolut',
    'N26'
] as const

/** Banque telle que renvoyée par Enable Banking, normalisée pour l'UI. */
export type BankAspsp = {
    name: string
    country: string
    beta: boolean
    psuTypes: string[]
    /** Durée maximale du consentement en jours, si fournie par la banque. */
    maximumConsentValidityDays: number | null
    bic: string | null
}

/** Normalise un libellé pour la recherche : minuscules, sans accents. */
export const normalizeBankSearchText = (value: string): string =>
    value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()

export const isPopularBankName = (name: string): boolean => {
    const normalized = normalizeBankSearchText(name)

    return BANK_POPULAR_BANKS.some((popular) => normalizeBankSearchText(popular) === normalized)
}

/** Banques populaires d'abord, puis ordre alphabétique. */
export const sortBankAspsps = (aspsps: BankAspsp[]): BankAspsp[] =>
    [...aspsps].sort((a, b) => {
        const popularA = isPopularBankName(a.name)
        const popularB = isPopularBankName(b.name)

        if (popularA !== popularB) return popularA ? -1 : 1

        return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
    })

/** Cinq tentatives de configuration par fenêtre de rate-limit. */
export const BANK_CREDENTIALS_RATE_LIMIT = 5
/** La vérification est un appel réseau : un peu plus permissive. */
export const BANK_VERIFY_RATE_LIMIT = 10
/** Le lancement d'un consentement est un appel réseau : dix tentatives. */
export const BANK_CONNECT_RATE_LIMIT = 10

/** Durée de validité demandée à la banque pour un consentement PSD2. */
export const BANK_CONSENT_VALIDITY_DAYS = 90
/** Durée de vie d'un state d'autorisation, avant expiration. */
export const BANK_AUTH_STATE_TTL_MINUTES = 10

/** Chemin exact du callback PSD2 (doit être enregistré tel quel dans Enable Banking). */
export const BANK_CALLBACK_PATH = '/api/bank/enablebanking/callback'

/** Page du wizard qui consomme le retour de consentement. */
export const BANK_UI_PATH = '/bank-sync'
export const BANK_UI_STEP_PARAM = 'step'
export const BANK_UI_ERROR_PARAM = 'bankError'

/** Étapes du parcours guidé, avant la finalisation post-callback. */
export const BANK_WIZARD_STEPS = [
    'account',
    'application',
    'activation',
    'verification',
    'bank'
] as const
export type BankWizardStep = typeof BANK_WIZARD_STEPS[number]

/** Toutes les vues acceptées par l'URL, y compris le mapping post-callback. */
export const BANK_UI_STEPS = [...BANK_WIZARD_STEPS, 'mapping'] as const
export type BankUiStep = typeof BANK_UI_STEPS[number]

/** Statut d'expiration d'un consentement PSD2. */
export type BankConsentStatus = 'ok' | 'soon' | 'expired'

/**
 * Calcule le statut d'expiration d'un consentement.
 *
 * - `expired` : date passée ou absente ;
 * - `soon` : expire dans les 7 jours ;
 * - `ok` : plus de 7 jours restants.
 */
export const getBankConsentStatus = (
    validUntil: Date | string | null | undefined,
    now: Date = new Date()
): BankConsentStatus | null => {
    if (!validUntil) return null

    const date = validUntil instanceof Date ? validUntil : new Date(validUntil)
    if (Number.isNaN(date.getTime())) return null

    const remainingMs = date.getTime() - now.getTime()
    if (remainingMs <= 0) return 'expired'
    if (remainingMs <= BANK_EXPIRATION_WARNING_DAYS * 24 * 60 * 60 * 1000) return 'soon'

    return 'ok'
}

/**
 * Événements de télémétrie de la connexion bancaire.
 *
 * Ils ne contiennent que des étapes, des issues, des durées et des codes
 * d'erreur : jamais de donnée bancaire, d'identifiant Enable Banking ni de
 * contenu de transaction.
 */
export const BANK_EVENT_NAMES = [
    'wizard_opened',
    'credentials_saved',
    'verification_completed',
    'consent_started',
    'callback_completed',
    'mapping_viewed',
    'sync_completed',
    'sync_cancelled',
    'account_unlinked',
    'connection_reconnected',
    'connection_disconnected'
] as const
export type BankEventName = typeof BANK_EVENT_NAMES[number]

export const BANK_EVENT_OUTCOMES = ['info', 'success', 'error'] as const
export type BankEventOutcome = typeof BANK_EVENT_OUTCOMES[number]

/** Étapes du funnel, dans l'ordre du parcours utilisateur. */
export const BANK_FUNNEL_STEPS = [
    'wizard_opened',
    'credentials_saved',
    'verification_completed',
    'consent_started',
    'callback_completed',
    'mapping_viewed',
    'sync_completed'
] as const satisfies readonly BankEventName[]
