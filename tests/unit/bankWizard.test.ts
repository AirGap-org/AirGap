import { describe, expect, it } from 'vitest'
import {
    BANK_WIZARD_STEP_META,
    BANK_WIZARD_TOTAL_MINUTES,
    buildBankRedirectUrl,
    canAccessBankWizardStep,
    getBankWizardErrorMessage,
    getBankWizardProgress,
    getBankWizardRemainingMinutes,
    getMaxReachableBankWizardStep,
    getNextBankWizardStep,
    getPreviousBankWizardStep,
    getBankAppIdError,
    isBankWizardStepCompleted,
    isValidBankAppId,
    parseStoredBankWizardStep,
    resolveBankWizardStep,
    type BankWizardServerState
} from '../../app/lib/bankWizard'

const unconfigured: BankWizardServerState = {
    configured: false,
    connectionStatus: null
}

const pending: BankWizardServerState = {
    configured: true,
    connectionStatus: 'pending'
}

const active: BankWizardServerState = {
    configured: true,
    connectionStatus: 'active',
    accountsCount: 3
}

const expired: BankWizardServerState = {
    configured: true,
    connectionStatus: 'expired',
    accountsCount: 3
}

const failed: BankWizardServerState = {
    configured: true,
    connectionStatus: 'error'
}

describe('étapes du wizard bancaire', () => {
    it('décrit cinq étapes et une durée totale', () => {
        expect(BANK_WIZARD_STEP_META).toHaveLength(5)
        expect(BANK_WIZARD_STEP_META.map((step) => step.id)).toEqual([
            'account',
            'application',
            'activation',
            'verification',
            'bank'
        ])
        expect(BANK_WIZARD_TOTAL_MINUTES).toBe(13)
    })
})

describe('gardes d’accès aux étapes', () => {
    it('n’autorise que les deux premières étapes sans configuration', () => {
        expect(canAccessBankWizardStep('account', unconfigured)).toBe(true)
        expect(canAccessBankWizardStep('application', unconfigured)).toBe(true)
        expect(canAccessBankWizardStep('activation', unconfigured)).toBe(false)
        expect(canAccessBankWizardStep('verification', unconfigured)).toBe(false)
        expect(canAccessBankWizardStep('bank', unconfigured)).toBe(false)
    })

    it('interdit la connexion bancaire tant que la vérification n’a pas réussi', () => {
        expect(getMaxReachableBankWizardStep(pending)).toBe('verification')
        expect(canAccessBankWizardStep('verification', pending)).toBe(true)
        expect(canAccessBankWizardStep('bank', pending)).toBe(false)
    })

    it('autorise la connexion après vérification, y compris si le consentement a expiré', () => {
        expect(getMaxReachableBankWizardStep(active)).toBe('bank')
        expect(getMaxReachableBankWizardStep(expired)).toBe('bank')
        expect(canAccessBankWizardStep('bank', active)).toBe(true)
        expect(canAccessBankWizardStep('bank', expired)).toBe(true)
    })
})

describe('reprise du wizard', () => {
    it('reprend à la première étape sans configuration', () => {
        expect(resolveBankWizardStep(unconfigured)).toBe('account')
        expect(resolveBankWizardStep(unconfigured, { stored: 'bank' })).toBe('account')
    })

    it('reprend après la configuration', () => {
        expect(resolveBankWizardStep(pending)).toBe('activation')
        expect(resolveBankWizardStep(pending, { requested: 'verification' })).toBe('verification')
        expect(resolveBankWizardStep(pending, { stored: 'bank' })).toBe('activation')
    })

    it('revient à la vérification après une vérification en échec', () => {
        expect(resolveBankWizardStep(failed)).toBe('verification')
        expect(resolveBankWizardStep(failed, { stored: 'bank' })).toBe('verification')
    })

    it('reprend à la connexion quand la banque est déjà autorisée', () => {
        expect(resolveBankWizardStep(active)).toBe('bank')
        expect(resolveBankWizardStep(active, { stored: 'account' })).toBe('account')
        expect(resolveBankWizardStep(expired)).toBe('bank')
    })

    it('accepte le retour de callback, même sans compte partagé', () => {
        expect(resolveBankWizardStep(active, { requested: 'mapping' })).toBe('mapping')
        expect(resolveBankWizardStep({ ...active, accountsCount: 0 }, { requested: 'mapping' }))
            .toBe('mapping')
        expect(resolveBankWizardStep(pending, { requested: 'mapping' })).toBe('activation')
    })

    it('ignore les valeurs d’URL ou de storage invalides', () => {
        expect(resolveBankWizardStep(active, { requested: 'evil', stored: 'mapping' }))
            .toBe('bank')
        expect(parseStoredBankWizardStep('evil')).toBeNull()
        expect(parseStoredBankWizardStep('verification')).toBe('verification')
    })
})

describe('navigation et progression', () => {
    it('enchaîne les étapes dans les deux sens', () => {
        expect(getNextBankWizardStep('account')).toBe('application')
        expect(getNextBankWizardStep('verification')).toBe('bank')
        expect(getNextBankWizardStep('bank')).toBeNull()
        expect(getNextBankWizardStep('mapping')).toBeNull()

        expect(getPreviousBankWizardStep('account')).toBeNull()
        expect(getPreviousBankWizardStep('bank')).toBe('verification')
        expect(getPreviousBankWizardStep('mapping')).toBe('bank')
    })

    it('calcule la progression et le temps restant', () => {
        expect(getBankWizardProgress('account')).toBeCloseTo(0.2)
        expect(getBankWizardProgress('bank')).toBe(1)
        expect(getBankWizardProgress('mapping')).toBe(1)

        expect(getBankWizardRemainingMinutes('account')).toBe(13)
        expect(getBankWizardRemainingMinutes('bank')).toBe(3)
        expect(getBankWizardRemainingMinutes('mapping')).toBe(0)
    })
})

describe('étapes terminées', () => {
    it('déduit l’avancement de l’état serveur', () => {
        expect(isBankWizardStepCompleted('account', unconfigured)).toBe(false)
        expect(isBankWizardStepCompleted('account', pending)).toBe(true)
        expect(isBankWizardStepCompleted('application', pending)).toBe(true)
        expect(isBankWizardStepCompleted('activation', pending)).toBe(false)
        expect(isBankWizardStepCompleted('verification', active)).toBe(true)
        expect(isBankWizardStepCompleted('bank', active)).toBe(true)
        expect(isBankWizardStepCompleted('bank', { ...active, accountsCount: 0 })).toBe(false)
    })
})

describe('messages d’erreur du callback', () => {
    it('traduit les codes connus et retombe sur un message générique', () => {
        expect(getBankWizardErrorMessage(null)).toBeNull()
        expect(getBankWizardErrorMessage('EB_NO_ACCOUNTS')).toContain('compte')
        expect(getBankWizardErrorMessage('BANK_CONSENT_CANCELLED')).toContain('annulée')
        expect(getBankWizardErrorMessage('CODE_INCONNU')).toContain('échoué')
    })
})

describe('URL de callback', () => {
    it('privilégie NUXT_PUBLIC_APP_URL', () => {
        expect(buildBankRedirectUrl('https://airgap.example.com', 'http://localhost:3000'))
            .toBe('https://airgap.example.com/api/bank/enablebanking/callback')
    })

    it('retombe sur l’origine du navigateur', () => {
        expect(buildBankRedirectUrl('', 'http://localhost:3000'))
            .toBe('http://localhost:3000/api/bank/enablebanking/callback')
    })

    it('renvoie le chemin relatif sans origine exploitable', () => {
        expect(buildBankRedirectUrl(null, null)).toBe('/api/bank/enablebanking/callback')
        expect(buildBankRedirectUrl('pas-une-url', '')).toBe('/api/bank/enablebanking/callback')
    })
})

describe('validation de l’App ID', () => {
    it('accepte un UUID et tolère les espaces', () => {
        expect(isValidBankAppId('550e8400-e29b-41d4-a716-446655440000')).toBe(true)
        expect(isValidBankAppId('  550e8400-e29b-41d4-a716-446655440000  ')).toBe(true)
    })

    it('refuse les identifiants mal formés', () => {
        expect(isValidBankAppId('')).toBe(false)
        expect(isValidBankAppId('pas-un-uuid')).toBe(false)
        expect(isValidBankAppId(null)).toBe(false)
        expect(getBankAppIdError('pas-un-uuid')).toContain('invalide')
        expect(getBankAppIdError('550e8400-e29b-41d4-a716-446655440000')).toBeNull()
    })
})
