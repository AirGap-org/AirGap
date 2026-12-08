import crypto from 'node:crypto'
import { EnableBankingError } from './enableBanking'

/**
 * Mapping des données Enable Banking vers le modèle AirGap.
 *
 * Ce module reste pur : aucun accès base ni réseau, pour être testé
 * directement et réutilisé par le service de synchronisation.
 */

/** Ordre de préférence pour le solde « booked » (ITBD), avec repli documenté. */
export const BANK_BALANCE_TYPE_PRIORITY = ['ITBD', 'CLBD', 'ITAV', 'CLAV', 'VALU'] as const

export const BANK_TRANSACTION_DESCRIPTION_FALLBACK = 'Transaction bancaire'
export const BANK_TRANSACTION_EXTERNAL_ID_MAX_LENGTH = 111

export type BankBalance = {
    type: string
    currency: string
    amount: number
}

export type MappedBankTransaction = {
    /** Identifiant brut fourni par la banque (transaction_id ou entry_reference). */
    externalId: string | null
    currency: string
    date: Date
    /** Montant signé : négatif pour un débit, positif pour un crédit. */
    signedAmount: number
    /** Montant absolu stocké dans transactions.amount. */
    amount: string
    description: string
    typeTransaction: 'revenu' | 'depense'
}

export type BankTransactionSkipReason =
    | 'not_booked'
    | 'unsupported_currency'
    | 'invalid_currency'
    | 'invalid_amount'
    | 'invalid_date'
    | 'unsupported_indicator'

export type BankTransactionMappingResult =
    | { ok: true, value: MappedBankTransaction }
    | { ok: false, reason: BankTransactionSkipReason }

const asRecord = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : null

const readString = (value: unknown, maxLength: number): string | null => {
    if (typeof value !== 'string') return null

    const trimmed = value.trim()
    if (!trimmed) return null

    return trimmed.slice(0, maxLength)
}

const normalizeCurrency = (value: unknown): string | null => {
    const currency = readString(value, 16)?.toUpperCase()

    return currency && /^[A-Z]{3}$/.test(currency) ? currency : null
}

/** Convertit un montant Enable Banking (chaîne décimale) en nombre. */
export const parseBankAmount = (value: unknown): number | null => {
    const raw = typeof value === 'number'
        ? String(value)
        : readString(value, 64)

    if (!raw) return null

    const normalized = raw.replace(/[\s\u00a0]/g, '').replace(',', '.')
    const amount = Number(normalized)

    return Number.isFinite(amount) ? amount : null
}

/**
 * Normalise une date bancaire (`YYYY-MM-DD` ou ISO) en minuit UTC.
 * Les dates sont des jours civils : on ne conserve pas l'heure locale.
 */
export const parseBankDate = (value: unknown): Date | null => {
    const raw = readString(value, 64)
    if (!raw) return null

    const datePart = raw.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null

    const date = new Date(`${datePart}T00:00:00.000Z`)

    return Number.isNaN(date.getTime()) ? null : date
}

const parseBalance = (value: unknown): BankBalance | null => {
    const balance = asRecord(value)
    if (!balance) return null

    const amountRecord = asRecord(balance.balance_amount)
    if (!amountRecord) return null

    const amount = parseBankAmount(amountRecord.amount)
    const currency = normalizeCurrency(amountRecord.currency)
    const type = readString(balance.balance_type, 16)?.toUpperCase()

    if (amount === null || !currency || !type) return null

    return { type, currency, amount }
}

/** Extrait les soldes d'une réponse GET /accounts/{uid}/balances. */
export const parseBankBalances = (payload: unknown): BankBalance[] => {
    const record = asRecord(payload)
    const balances = record && Array.isArray(record.balances) ? record.balances : []

    return balances
        .map(parseBalance)
        .filter((balance): balance is BankBalance => Boolean(balance))
}

/**
 * Choisit le solde de référence.
 *
 * ITBD (interim booked) est le solde comptable observé chez Nordea ; on
 * retombe sur CLBD puis ITAV/CLAV/VALU. La devise préférée est prioritaire,
 * mais on renvoie un solde d'une autre devise pour pouvoir le signaler.
 */
export const pickBookedBalance = (
    balances: BankBalance[],
    preferredCurrency = 'EUR'
): BankBalance | null => {
    if (balances.length === 0) return null

    const preferred = balances.filter((balance) => balance.currency === preferredCurrency)
    const candidates = preferred.length > 0 ? preferred : balances

    for (const type of BANK_BALANCE_TYPE_PRIORITY) {
        const match = candidates.find((balance) => balance.type === type)
        if (match) return match
    }

    return candidates[0] ?? null
}

const collectRemittance = (value: unknown): string | null => {
    if (Array.isArray(value)) {
        const parts = value
            .map((entry) => readString(entry, 500))
            .filter((entry): entry is string => Boolean(entry))

        return parts.length > 0 ? [...new Set(parts)].join(' ') : null
    }

    return readString(value, 1000)
}

const readPartyName = (value: unknown): string | null => {
    const party = asRecord(value)

    return party ? readString(party.name, 255) : null
}

const readBankTransactionCode = (value: unknown): string | null => {
    const code = asRecord(value)

    return code ? readString(code.description, 255) : null
}

/**
 * Construit un libellé lisible : contrepartie, puis informations de
 * remise, puis code bancaire, puis note. Les doublons exacts sont retirés.
 */
export const buildBankTransactionDescription = (
    raw: Record<string, unknown>,
    indicator: 'CRDT' | 'DBIT'
): string => {
    const counterparty = indicator === 'DBIT'
        ? readPartyName(raw.creditor)
        : readPartyName(raw.debtor)
    const remittance = collectRemittance(raw.remittance_information)
    const bankCode = readBankTransactionCode(raw.bank_transaction_code)
    const note = readString(raw.note, 1000)

    const seen = new Set<string>()
    const parts: string[] = []

    for (const candidate of [counterparty, remittance, bankCode, note]) {
        if (!candidate) continue

        const key = candidate.toLowerCase()
        if (seen.has(key)) continue

        seen.add(key)
        parts.push(candidate)
    }

    return (parts.join(' — ') || BANK_TRANSACTION_DESCRIPTION_FALLBACK).slice(0, 1000)
}

/**
 * Convertit une transaction Enable Banking en écriture AirGap.
 *
 * Seules les transactions BOOK en EUR sont retenues. Un `transaction_id`
 * absent est remplacé par `entry_reference`.
 */
export const mapBankTransaction = (
    value: unknown,
    options: { preferredCurrency?: string, defaultCurrency?: string } = {}
): BankTransactionMappingResult => {
    const raw = asRecord(value)
    if (!raw) return { ok: false, reason: 'invalid_amount' }

    const status = readString(raw.status, 16)?.toUpperCase()
    if (status && status !== 'BOOK') {
        return { ok: false, reason: 'not_booked' }
    }

    const indicator = readString(raw.credit_debit_indicator, 8)?.toUpperCase()
    if (indicator !== 'CRDT' && indicator !== 'DBIT') {
        return { ok: false, reason: 'unsupported_indicator' }
    }

    const amountRecord = asRecord(raw.transaction_amount)
    const rawAmount = amountRecord ? parseBankAmount(amountRecord.amount) : null
    if (rawAmount === null) {
        return { ok: false, reason: 'invalid_amount' }
    }

    const currency = normalizeCurrency(amountRecord?.currency)
        ?? normalizeCurrency(options.defaultCurrency)
    if (!currency) {
        return { ok: false, reason: 'invalid_currency' }
    }

    const preferredCurrency = options.preferredCurrency ?? 'EUR'
    if (currency !== preferredCurrency) {
        return { ok: false, reason: 'unsupported_currency' }
    }

    const date = parseBankDate(raw.booking_date)
        ?? parseBankDate(raw.value_date)
        ?? parseBankDate(raw.transaction_date)
    if (!date) {
        return { ok: false, reason: 'invalid_date' }
    }

    const externalId = readString(raw.transaction_id, BANK_TRANSACTION_EXTERNAL_ID_MAX_LENGTH)
        ?? readString(raw.entry_reference, BANK_TRANSACTION_EXTERNAL_ID_MAX_LENGTH)
    const signedAmount = indicator === 'DBIT'
        ? -Math.abs(rawAmount)
        : Math.abs(rawAmount)

    return {
        ok: true,
        value: {
            externalId,
            currency,
            date,
            signedAmount,
            amount: String(Math.abs(rawAmount)),
            description: buildBankTransactionDescription(raw, indicator),
            typeTransaction: indicator === 'DBIT' ? 'depense' : 'revenu'
        }
    }
}

/** Extrait la page de transactions et la clé de continuation. */
export const parseBankTransactionsPage = (
    payload: unknown
): { transactions: unknown[], continuationKey: string | null } => {
    const record = asRecord(payload)

    if (!record || !Array.isArray(record.transactions)) {
        throw new EnableBankingError('EB_UNKNOWN')
    }

    return {
        transactions: record.transactions,
        continuationKey: readString(record.continuation_key, 512)
    }
}

/**
 * Espace de nommage stable des identifiants externes.
 *
 * L'index unique porte sur (userId, source, externalId) : deux comptes
 * bancaires peuvent renvoyer la même `entry_reference`. On préfixe donc par
 * l'empreinte courte de l'`identificationHash`, stable après reconnexion.
 */
export const buildBankExternalId = (
    identificationHash: string,
    externalId: string | null
): string | null => {
    if (!externalId) return null

    const namespace = crypto
        .createHash('sha256')
        .update(identificationHash)
        .digest('hex')
        .slice(0, 16)

    // Un identifiant trop long est haché plutôt que tronqué : deux valeurs
    // différentes ne doivent jamais produire le même externalId.
    const suffix = externalId.length > BANK_TRANSACTION_EXTERNAL_ID_MAX_LENGTH
        ? crypto.createHash('sha256').update(externalId).digest('hex')
        : externalId

    return `${namespace}:${suffix}`
}

/** Arrondit un montant au millier le plus proche, pour numeric(15, 3). */
export const roundBankAmount = (value: number): number =>
    Math.round(value * 1000) / 1000

/**
 * Reconstruit le solde initial pour que le solde courant AirGap
 * (solde initial + mouvements) corresponde au solde bancaire.
 */
export const calculateOpeningBalance = (bankBalance: number, netMovement: number): number =>
    roundBankAmount(bankBalance - netMovement)
