import { BANK_CALLBACK_PATH, BANK_WIZARD_STEPS, type BankWizardStep } from '~~/shared/bank'

/**
 * Machine à états du parcours guidé de connexion bancaire.
 *
 * Fonctions pures : aucune dépendance au DOM, au réseau ou à Nuxt. Elles sont
 * réutilisées par la page `/bank-sync` et couvertes par des tests unitaires.
 */

export type BankWizardViewStep = BankWizardStep | 'mapping'

export type BankWizardServerState = {
    configured: boolean
    connectionStatus: string | null
    accountsCount?: number
}

export type BankWizardStepMeta = {
    id: BankWizardStep
    label: string
    shortLabel: string
    description: string
    durationMinutes: number
}

/** Clé localStorage : l'étape est locale, jamais envoyée au serveur. */
export const BANK_WIZARD_STORAGE_KEY = 'airgap.bank-wizard-step'
/** Cases d'avancement locales (compte créé, comptes liés). */
export const BANK_WIZARD_ACCOUNT_CREATED_KEY = 'airgap.bank-wizard-account-created'
export const BANK_WIZARD_ACCOUNTS_LINKED_KEY = 'airgap.bank-wizard-accounts-linked'

/**
 * URL de callback absolue affichée à l'utilisateur.
 *
 * `NUXT_PUBLIC_APP_URL` est prioritaire : derrière un reverse proxy, l'origine
 * du navigateur peut différer de l'URL enregistrée dans Enable Banking.
 */
export const buildBankRedirectUrl = (
    appUrl?: string | null,
    fallbackOrigin?: string | null
): string => {
    const origin = (appUrl ?? '').trim() || (fallbackOrigin ?? '').trim()
    if (!origin) return BANK_CALLBACK_PATH

    try {
        return new URL(BANK_CALLBACK_PATH, origin).toString()
    } catch {
        return BANK_CALLBACK_PATH
    }
}

export const BANK_WIZARD_STEP_META: readonly BankWizardStepMeta[] = [
    {
        id: 'account',
        label: 'Créer un compte Enable Banking',
        shortLabel: 'Compte',
        description: 'Ouvrez Enable Banking et créez votre compte personnel gratuit.',
        durationMinutes: 2
    },
    {
        id: 'application',
        label: 'Configurer votre application',
        shortLabel: 'Application',
        description: 'Renseignez l’App ID et le certificat fournis par Enable Banking.',
        durationMinutes: 5
    },
    {
        id: 'activation',
        label: 'Activer l’application',
        shortLabel: 'Activation',
        description: 'Liez vos comptes dans la console Enable Banking pour activer l’accès AIS.',
        durationMinutes: 2
    },
    {
        id: 'verification',
        label: 'Vérifier la configuration',
        shortLabel: 'Vérification',
        description: 'AirGap contrôle la clé, l’environnement, l’URL de retour et l’accès AIS.',
        durationMinutes: 1
    },
    {
        id: 'bank',
        label: 'Connecter votre banque',
        shortLabel: 'Banque',
        description: 'Choisissez votre banque et autorisez la lecture de vos comptes.',
        durationMinutes: 3
    }
] as const

export const BANK_WIZARD_TOTAL_MINUTES = BANK_WIZARD_STEP_META
    .reduce((total, step) => total + step.durationMinutes, 0)

const getStepIndex = (step: BankWizardStep): number => BANK_WIZARD_STEPS.indexOf(step)

export const isBankWizardStep = (value: unknown): value is BankWizardStep =>
    typeof value === 'string' && (BANK_WIZARD_STEPS as readonly string[]).includes(value)

export const isBankWizardViewStep = (value: unknown): value is BankWizardViewStep =>
    isBankWizardStep(value) || value === 'mapping'

export const getBankWizardMeta = (step: BankWizardStep): BankWizardStepMeta =>
    BANK_WIZARD_STEP_META.find((entry) => entry.id === step) ?? BANK_WIZARD_STEP_META[0]!

/**
 * Un consentement `active` ou `expired` signifie que la vérification a réussi.
 * Une connexion expirée reste reconnectable sans repasser par la configuration.
 */
export const hasVerifiedBankApplication = (state: BankWizardServerState): boolean =>
    state.connectionStatus === 'active' || state.connectionStatus === 'expired'

/** Étape la plus lointaine autorisée par l'état serveur. */
export const getMaxReachableBankWizardStep = (state: BankWizardServerState): BankWizardStep => {
    if (hasVerifiedBankApplication(state)) return 'bank'
    if (state.configured) return 'verification'
    return 'application'
}

/** Garde d'accès : on ne saute pas la vérification pour connecter une banque. */
export const canAccessBankWizardStep = (
    step: BankWizardStep,
    state: BankWizardServerState
): boolean => {
    const index = getStepIndex(step)
    if (index < 0) return false

    return index <= getStepIndex(getMaxReachableBankWizardStep(state))
}

/**
 * Choisit l'étape affichée.
 *
 * Priorité : retour de callback (`mapping`) → paramètre d'URL valide → étape
 * locale → reprise logique selon l'état serveur.
 *
 * Le mapping est accessible même quand la banque n'a partagé aucun compte :
 * l'écran affiche alors un guide de récupération au lieu d'une impasse.
 */
export const resolveBankWizardStep = (
    state: BankWizardServerState,
    options: { requested?: unknown, stored?: unknown } = {}
): BankWizardViewStep => {
    if (options.requested === 'mapping' && state.connectionStatus === 'active') {
        return 'mapping'
    }

    if (isBankWizardStep(options.requested) && canAccessBankWizardStep(options.requested, state)) {
        return options.requested
    }

    if (isBankWizardStep(options.stored) && canAccessBankWizardStep(options.stored, state)) {
        return options.stored
    }

    if (isBankWizardStep(options.requested)) {
        return getMaxReachableBankWizardStep(state)
    }

    if (state.connectionStatus === 'error') return 'verification'
    if (hasVerifiedBankApplication(state)) return 'bank'
    if (state.configured) return 'activation'

    return 'account'
}

export const getNextBankWizardStep = (step: BankWizardViewStep): BankWizardStep | null => {
    if (step === 'mapping') return null

    return BANK_WIZARD_STEPS[getStepIndex(step) + 1] ?? null
}

export const getPreviousBankWizardStep = (step: BankWizardViewStep): BankWizardStep | null => {
    if (step === 'mapping') return 'bank'

    const index = getStepIndex(step)

    return index > 0 ? BANK_WIZARD_STEPS[index - 1]! : null
}

/** Progression de 0 à 1 ; le mapping est la finalisation à 100 %. */
export const getBankWizardProgress = (step: BankWizardViewStep): number => {
    if (step === 'mapping') return 1

    return (getStepIndex(step) + 1) / BANK_WIZARD_STEPS.length
}

export const isBankWizardStepCompleted = (
    step: BankWizardStep,
    state: BankWizardServerState
): boolean => {
    if (step === 'account' || step === 'application') return state.configured

    if (step === 'activation' || step === 'verification') {
        return hasVerifiedBankApplication(state)
    }

    return state.connectionStatus === 'active' && (state.accountsCount ?? 0) > 0
}

/** Minutes restantes à partir de l'étape courante. */
export const getBankWizardRemainingMinutes = (step: BankWizardViewStep): number => {
    if (step === 'mapping') return 0

    return BANK_WIZARD_STEP_META
        .slice(getStepIndex(step))
        .reduce((total, entry) => total + entry.durationMinutes, 0)
}

/** Décode l'étape mémorisée sans faire confiance à localStorage. */
export const parseStoredBankWizardStep = (value: unknown): BankWizardStep | null =>
    isBankWizardStep(value) ? value : null

/** Messages d'erreur renvoyés par le callback PSD2 (query `bankError`). */
export const BANK_WIZARD_ERROR_MESSAGES: Record<string, string> = {
    BANK_CONSENT_CANCELLED: 'La connexion a été annulée dans votre banque. Vous pouvez réessayer quand vous voulez.',
    BANK_CONSENT_INVALID_STATE: 'Le lien de connexion a expiré ou a déjà été utilisé. Relancez la connexion.',
    BANK_CONSENT_INVALID: 'La banque n’a pas renvoyé d’autorisation. Relancez la connexion.',
    EB_NO_ACCOUNTS: 'Aucun compte n’a été partagé. Sélectionnez au moins un compte dans Enable Banking.',
    EB_CONSENT_EXPIRED: 'Le consentement a expiré. Reconnectez votre banque pour reprendre la synchronisation.',
    EB_KEY_INVALID: 'La clé privée est invalide. Vérifiez le certificat dans Enable Banking.',
    EB_REDIRECT_MISSING: 'L’URL de retour n’est pas autorisée dans Enable Banking.',
    EB_APP_INACTIVE: 'L’application Enable Banking n’est pas active.',
    EB_AIS_MISSING: 'Le service AIS n’est pas activé sur votre application Enable Banking.',
    EB_ENV_MISMATCH: 'L’environnement de l’application ne correspond pas (Sandbox ou Production).'
}

export const getBankWizardErrorMessage = (code: string | null): string | null => {
    if (!code) return null

    return BANK_WIZARD_ERROR_MESSAGES[code]
        ?? 'La connexion a échoué. Vérifiez votre configuration puis réessayez.'
}

/** App ID Enable Banking : UUID fourni par la console. */
export const BANK_APP_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isValidBankAppId = (value: unknown): value is string =>
    typeof value === 'string' && BANK_APP_ID_PATTERN.test(value.trim())

export const getBankAppIdError = (value: unknown): string | null =>
    isValidBankAppId(value)
        ? null
        : 'App ID invalide : collez l’identifiant fourni par Enable Banking.'
