import {
    BANK_DEFAULT_HISTORY_DAYS,
    BANK_ASPSP_SEARCH_MAX_LENGTH,
    normalizeBankSearchText,
    type BankAspsp,
    type BankHistoryDays
} from '~~/shared/bank'

/**
 * Helpers purs de l'écran de mapping.
 *
 * Aucun accès DOM, réseau ou Nuxt : ces fonctions sont testées directement et
 * réutilisées par la page `/bank-sync`.
 */

export type BankMappingContext = {
    connection: {
        id: string
        appName: string | null
        environment: string
        status: string
    }
    session: {
        id: string
        aspspName: string
        aspspCountry: string
        accessValidUntil: Date | string
        status: string
    }
    accounts: BankMappingAccount[]
}

export type BankMappingAccount = {
    id: string
    name: string | null
    ibanMask: string | null
    currency: string | null
    status: string
    lastBalance: number | null
    syncFromDate: Date | string | null
    linkedAccount: {
        id: string
        accountName: string
    } | null
}

export type AirGapAccountOption = {
    id: string
    accountName: string
    currentBalance?: number | string | null
}

export type BankAccountSelection = {
    selected: boolean
    /** `new` crée un compte AirGap, sinon l'id d'un compte existant. */
    target: string
}

export type BankMappingSelection = Record<string, BankAccountSelection>

export type BankImportPayload = {
    bankAccountIds: string[]
    mapping: Array<{
        bankAccountId: string
        airgapAccountId: string | null
    }>
    historyDays: BankHistoryDays
    /** Reprend au lendemain de la dernière transaction du compte cible. */
    sinceLastTransaction: boolean
}

export type BankAccountOverlap = {
    accountId: string
    transactionCount: number
}

export type BankOverlapWarning = {
    /** Comptes bancaires dont la cible contient déjà des transactions. */
    targeted: Array<{
        bankAccountId: string
        airgapAccountId: string
        transactionCount: number
    }>
    /** Comptes sélectionnés qui créeront un nouveau compte AirGap. */
    newTargets: number
    /** Vrai dès qu'un doublon est possible. */
    hasRisk: boolean
}

/**
 * Détecte le chevauchement entre la période demandée à la banque et les
 * transactions déjà présentes dans les comptes AirGap.
 *
 * Un compte cible déjà alimenté peut produire des doublons ; un nouveau
 * compte les rend systématiques, puisque l'historique existant reste dans
 * l'ancien compte.
 */
export const getBankOverlapWarning = (
    accounts: BankMappingAccount[],
    selection: BankMappingSelection,
    overlaps: BankAccountOverlap[]
): BankOverlapWarning => {
    const counts = new Map(overlaps.map((overlap) => [overlap.accountId, overlap.transactionCount]))
    const selected = getSelectedBankAccounts(accounts, selection)
    const targeted: BankOverlapWarning['targeted'] = []
    let newTargets = 0
    let hasRisk = false

    for (const account of selected) {
        const target = selection[account.id]?.target ?? 'new'

        if (target === 'new') {
            newTargets += 1
            // Les transactions existantes resteraient dans un autre compte :
            // le total serait compté deux fois.
            if (counts.size > 0) hasRisk = true
            continue
        }

        const transactionCount = counts.get(target) ?? 0
        if (transactionCount > 0) {
            targeted.push({
                bankAccountId: account.id,
                airgapAccountId: target,
                transactionCount
            })
            hasRisk = true
        }
    }

    return { targeted, newTargets, hasRisk }
}

/** Tous les comptes sont sélectionnés ; un rattachement existant est conservé. */
export const getDefaultBankMappingSelection = (
    accounts: BankMappingAccount[]
): BankMappingSelection => Object.fromEntries(
    accounts.map((account) => [
        account.id,
        { selected: true, target: account.linkedAccount?.id ?? 'new' }
    ])
)

/** Ajoute les comptes nouvellement découverts sans écraser les choix existants. */
export const mergeBankMappingSelection = (
    current: BankMappingSelection,
    accounts: BankMappingAccount[]
): BankMappingSelection => {
    const next: BankMappingSelection = { ...current }

    for (const account of accounts) {
        if (!next[account.id]) {
            next[account.id] = { selected: true, target: account.linkedAccount?.id ?? 'new' }
        }
    }

    return next
}

export const getSelectedBankAccounts = (
    accounts: BankMappingAccount[],
    selection: BankMappingSelection
): BankMappingAccount[] => accounts.filter((account) => selection[account.id]?.selected !== false)

export const isBankImportReady = (
    accounts: BankMappingAccount[],
    selection: BankMappingSelection
): boolean => getSelectedBankAccounts(accounts, selection).length > 0

/**
 * Décide si l'import démarre seul à l'ouverture de l'écran de mapping.
 *
 * `alreadyAttempted` couvre le remontage du composant et les retours dans le
 * wizard : un import automatique déjà tenté ne doit pas être relancé (quota de
 * synchronisations manuelles et conflit `BANK_SYNC_IN_PROGRESS`).
 */
export const shouldAutoStartBankImport = (
    accounts: BankMappingAccount[],
    selection: BankMappingSelection,
    alreadyAttempted: boolean
): boolean => !alreadyAttempted && isBankImportReady(accounts, selection)

/** Construit le corps exact attendu par `POST /sync`. */
export const buildBankImportPayload = (
    accounts: BankMappingAccount[],
    selection: BankMappingSelection,
    historyDays: BankHistoryDays = BANK_DEFAULT_HISTORY_DAYS,
    sinceLastTransaction = false
): BankImportPayload => {
    const selected = getSelectedBankAccounts(accounts, selection)

    return {
        bankAccountIds: selected.map((account) => account.id),
        mapping: selected.map((account) => {
            const target = selection[account.id]?.target ?? 'new'

            return {
                bankAccountId: account.id,
                airgapAccountId: target === 'new' ? null : target
            }
        }),
        historyDays,
        sinceLastTransaction
    }
}

/** Filtre local complémentaire à la recherche serveur. */
export const filterBankAspsps = (aspsps: BankAspsp[], search: string): BankAspsp[] => {
    const query = normalizeBankSearchText(search.slice(0, BANK_ASPSP_SEARCH_MAX_LENGTH))
    if (!query) return aspsps

    return aspsps.filter((aspsp) => normalizeBankSearchText(
        [aspsp.name, aspsp.bic ?? ''].join(' ')
    ).includes(query))
}

export type BankSyncResultLike = {
    runId: string | null
    status: 'success' | 'partial' | 'failed' | 'skipped'
    transactionsImported: number
}

/** Un lot annulable est un run terminé, avec au moins un import. */
export const isBankImportRollbackAvailable = (
    result: BankSyncResultLike | null | undefined
): boolean => Boolean(
    result
    && result.runId
    && ['success', 'partial', 'failed'].includes(result.status)
    && result.transactionsImported > 0
)

const BANK_WARNING_MESSAGES: Record<string, string> = {
    EB_BANK_ERROR: 'Certaines données bancaires n’ont pas pu être lues.',
    EB_RATE_LIMITED: 'La banque a temporairement limité les requêtes ; réessayez plus tard.',
    BANK_SYNC_UNSUPPORTED_CURRENCY: 'Les transactions dans une autre devise que l’euro ont été ignorées.',
    BANK_SYNC_HISTORY_REDUCED: 'Votre banque limite l’historique à 30 jours ; les transactions plus anciennes n’ont pas été importées.',
    EB_CONSENT_EXPIRED: 'Le consentement a expiré pendant l’import.',
    EB_KEY_INVALID: 'La clé privée n’a pas permis de finaliser l’import.'
}

export const getBankWarningMessage = (code: string): string =>
    BANK_WARNING_MESSAGES[code] ?? 'Un avertissement a été signalé pendant l’import.'

/** Résumé lisible d'un résultat d'import. */
export const getBankImportStatusLabel = (
    status: BankSyncResultLike['status']
): string => {
    if (status === 'success') return 'Import terminé'
    if (status === 'partial') return 'Import partiel'
    if (status === 'failed') return 'Import échoué'

    return 'Import ignoré'
}
