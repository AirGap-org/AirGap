import { db } from '#server/db'
import { bankEvents } from '~~/drizzle/schema'
import {
    BANK_EVENT_NAMES,
    BANK_EVENT_OUTCOMES,
    BANK_UI_STEPS,
    type BankEventName,
    type BankEventOutcome,
    type BankUiStep
} from '~~/shared/bank'

/**
 * Journalisation produit de la connexion bancaire.
 *
 * La fonction est volontairement tolérante aux pannes : une erreur de
 * télémétrie ne doit jamais faire échouer une connexion ou une synchronisation.
 * Elle n'écrit que des données non sensibles (étape, issue, durée, code
 * d'erreur) et ignore tout champ inconnu.
 */
export type BankEventInput = {
    userId: string
    connectionId?: string | null
    event: BankEventName
    step?: BankUiStep | null
    outcome?: BankEventOutcome
    errorCode?: string | null
    durationMs?: number | null
}

const MAX_DURATION_MS = 24 * 60 * 60 * 1000
/** Seuls les codes métier AirGap/Enable Banking sont conservés. */
const ERROR_CODE_PATTERN = /^(?:BANK|EB)_[A-Z0-9_]{1,60}$/

/** Ne conserve qu'un code métier stable, jamais un message ou une donnée libre. */
export const sanitizeBankErrorCode = (value: unknown): string | null => {
    if (typeof value !== 'string') return null

    const trimmed = value.trim()
    return ERROR_CODE_PATTERN.test(trimmed) ? trimmed : null
}

/** Durée bornée et arrondie, ou null si absente/invalide. */
export const sanitizeBankDuration = (value: unknown): number | null => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null

    return Math.min(MAX_DURATION_MS, Math.round(value))
}

const isBankEventName = (value: unknown): value is BankEventName =>
    typeof value === 'string' && (BANK_EVENT_NAMES as readonly string[]).includes(value)

const isBankOutcome = (value: unknown): value is BankEventOutcome =>
    typeof value === 'string' && (BANK_EVENT_OUTCOMES as readonly string[]).includes(value)

const isBankUiStep = (value: unknown): value is BankUiStep =>
    typeof value === 'string' && (BANK_UI_STEPS as readonly string[]).includes(value)

export const recordBankEvent = async (input: BankEventInput): Promise<void> => {
    try {
        if (!isBankEventName(input.event)) return

        await db.insert(bankEvents).values({
            userId: input.userId,
            connectionId: input.connectionId ?? null,
            event: input.event,
            step: isBankUiStep(input.step) ? input.step : null,
            outcome: isBankOutcome(input.outcome) ? input.outcome : 'info',
            errorCode: sanitizeBankErrorCode(input.errorCode),
            durationMs: sanitizeBankDuration(input.durationMs)
        })
    } catch {
        // Télémétrie best-effort : aucune remontée vers l'utilisateur.
    }
}

/** Raccourci pour les routes : durée calculée depuis un timestamp `Date.now()`. */
export const bankEventDuration = (startedAt: number): number =>
    sanitizeBankDuration(Date.now() - startedAt) ?? 0
