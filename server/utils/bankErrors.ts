import type { H3Event } from 'h3'
import { setResponseHeader } from 'h3'
import {
    ENABLE_BANKING_ERROR_ACTIONS,
    ENABLE_BANKING_ERROR_MESSAGES,
    isEnableBankingError,
    type EnableBankingErrorCode
} from '#server/utils/enableBanking'
import { checkRateLimit, consumeRateLimitAttempt } from '#server/utils/rateLimit'

/**
 * Codes d'erreur propres aux routes AirGap (hors erreurs Enable Banking).
 * Chaque code porte un message et une action concrète pour l'interface.
 */
export const BANK_ROUTE_ERROR_CODES = [
    'BANK_APP_ID_TAKEN',
    'BANK_CONNECTION_EXISTS',
    'BANK_NOT_CONFIGURED',
    'BANK_NOT_VERIFIED',
    'BANK_RATE_LIMITED',
    'BANK_APP_URL_INVALID',
    'BANK_API_URL_INVALID',
    'BANK_ACCOUNT_NOT_FOUND',
    'BANK_INVALID_INPUT',
    'BANK_CONSENT_INVALID_STATE',
    'BANK_CONSENT_CANCELLED',
    'BANK_CONSENT_INVALID',
    'BANK_SYNC_IN_PROGRESS',
    'BANK_SYNC_RATE_LIMITED',
    'BANK_SYNC_UNSUPPORTED_CURRENCY',
    'BANK_SYNC_RUN_NOT_FOUND'
] as const

export type BankRouteErrorCode = typeof BANK_ROUTE_ERROR_CODES[number]

export type BankErrorCode = EnableBankingErrorCode | BankRouteErrorCode

type BankErrorDefinition = {
    message: string
    action: string
    statusCode: number
}

export const BANK_ROUTE_ERROR_DEFINITIONS: Record<BankRouteErrorCode, BankErrorDefinition> = {
    BANK_APP_ID_TAKEN: {
        message: 'Cet App ID est déjà associé à une autre connexion AirGap.',
        action: "Utilisez l'App ID de votre propre application Enable Banking.",
        statusCode: 409
    },
    BANK_CONNECTION_EXISTS: {
        message: 'Une connexion bancaire active existe déjà.',
        action: "Déconnectez-la avant d'enregistrer une nouvelle application Enable Banking.",
        statusCode: 409
    },
    BANK_NOT_CONFIGURED: {
        message: "Aucune application Enable Banking n'est enregistrée.",
        action: 'Renseignez votre App ID et votre certificat avant de continuer.',
        statusCode: 400
    },
    BANK_NOT_VERIFIED: {
        message: "L'application Enable Banking n'est pas encore vérifiée.",
        action: 'Lancez la vérification de la configuration puis réessayez.',
        statusCode: 409
    },
    BANK_RATE_LIMITED: {
        message: 'Trop de tentatives de configuration.',
        action: 'Attendez quelques minutes avant de réessayer.',
        statusCode: 429
    },
    BANK_APP_URL_INVALID: {
        message: "L'URL publique de l'application est invalide ou absente.",
        action: 'Renseignez NUXT_PUBLIC_APP_URL avec une URL complète (HTTPS en production).',
        statusCode: 500
    },
    BANK_API_URL_INVALID: {
        message: "L'URL de l'API Enable Banking est invalide.",
        action: 'Corrigez NUXT_BANK_SYNC_API_BASE_URL ou laissez-la vide pour utiliser api.enablebanking.com.',
        statusCode: 500
    },
    BANK_ACCOUNT_NOT_FOUND: {
        message: "Ce compte bancaire n'existe pas ou ne vous appartient pas.",
        action: 'Rechargez la liste de vos comptes bancaires.',
        statusCode: 404
    },
    BANK_INVALID_INPUT: {
        message: 'Les informations fournies sont invalides.',
        action: 'Corrigez le champ signalé puis réessayez.',
        statusCode: 400
    },
    BANK_CONSENT_INVALID_STATE: {
        message: "Le lien de connexion est invalide, expiré ou déjà utilisé.",
        action: 'Relancez la connexion bancaire depuis AirGap.',
        statusCode: 400
    },
    BANK_CONSENT_CANCELLED: {
        message: 'La connexion a été annulée dans votre banque.',
        action: 'Relancez la connexion quand vous êtes prêt.',
        statusCode: 400
    },
    BANK_CONSENT_INVALID: {
        message: "La banque n'a pas renvoyé de code d'autorisation.",
        action: 'Relancez la connexion bancaire depuis AirGap.',
        statusCode: 400
    },
    BANK_SYNC_IN_PROGRESS: {
        message: 'Une synchronisation bancaire est déjà en cours.',
        action: 'Patientez quelques instants avant de relancer la synchronisation.',
        statusCode: 409
    },
    BANK_SYNC_RATE_LIMITED: {
        message: 'Trop de synchronisations manuelles aujourd’hui.',
        action: 'Attendez demain pour relancer une synchronisation manuelle.',
        statusCode: 429
    },
    BANK_SYNC_UNSUPPORTED_CURRENCY: {
        message: 'Ce compte utilise une devise non prise en charge pour le moment.',
        action: 'Seuls les comptes en euros sont synchronisés dans cette version.',
        statusCode: 422
    },
    BANK_SYNC_RUN_NOT_FOUND: {
        message: "Ce lot d'import bancaire n'existe pas ou ne vous appartient pas.",
        action: 'Rechargez vos comptes puis relancez l’import.',
        statusCode: 404
    }
}

export interface BankErrorPayload {
    code: BankErrorCode
    message: string
    action: string
    statusCode: number
    retryAfterSeconds?: number
    upstreamStatus?: number
    upstreamCode?: string
}

const getDefinition = (code: BankErrorCode): BankErrorDefinition => {
    if (code in BANK_ROUTE_ERROR_DEFINITIONS) {
        return BANK_ROUTE_ERROR_DEFINITIONS[code as BankRouteErrorCode]
    }

    const enableBankingCode = code as EnableBankingErrorCode

    return {
        message: ENABLE_BANKING_ERROR_MESSAGES[enableBankingCode],
        action: ENABLE_BANKING_ERROR_ACTIONS[enableBankingCode],
        statusCode: 400
    }
}

/** Construit une erreur HTTP AirGap homogène : code métier + action UI. */
export const bankError = (
    code: BankErrorCode,
    options: { event?: H3Event, retryAfterSec?: number, statusCode?: number, message?: string } = {}
): Error => {
    const definition = getDefinition(code)
    const statusCode = options.statusCode ?? definition.statusCode

    if (options.event && options.retryAfterSec !== undefined) {
        setResponseHeader(options.event, 'Retry-After', options.retryAfterSec)
    }

    const error = createError({
        statusCode,
        message: options.message ?? definition.message,
        data: {
            code,
            action: definition.action,
            ...(options.retryAfterSec !== undefined ? { retryAfterSeconds: options.retryAfterSec } : {})
        }
    }) as Error & { code?: BankErrorCode }

    // `code` reste accessible aux services/tests, en plus de `data.code`.
    error.code = code

    return error
}

/**
 * Rate-limit des routes bancaires : même stockage que le reste de
 * l'application, mais avec un code et une action exploitables par l'UI.
 */
export const enforceBankRateLimit = async (
    scope: string,
    key: string,
    maxAttempts: number,
    event?: H3Event
): Promise<void> => {
    const check = await checkRateLimit(scope, key)

    if (!check.allowed) {
        throw bankError('BANK_RATE_LIMITED', { event, retryAfterSec: check.retryAfterSec })
    }

    const attempt = await consumeRateLimitAttempt(scope, key, maxAttempts + 1)

    if (!attempt.allowed) {
        throw bankError('BANK_RATE_LIMITED', { event, retryAfterSec: attempt.retryAfterSec })
    }
}

/** Convertit n'importe quelle erreur bancaire en payload API stable. */export const toBankErrorPayload = (error: unknown): BankErrorPayload => {
    if (isEnableBankingError(error)) {
        const definition = getDefinition(error.code)

        return {
            code: error.code,
            message: definition.message,
            action: definition.action,
            statusCode: error.statusCode,
            retryAfterSeconds: error.retryAfterSeconds,
            upstreamStatus: error.upstreamStatus,
            upstreamCode: error.upstreamCode
        }
    }

    const candidate = error as {
        statusCode?: number
        message?: string
        code?: string
        data?: { code?: string, action?: string }
    }

    const code = (candidate?.data?.code ?? candidate?.code) as BankErrorCode | undefined

    if (code && (code in BANK_ROUTE_ERROR_DEFINITIONS || ENABLE_BANKING_ERROR_MESSAGES[code as EnableBankingErrorCode])) {
        const definition = getDefinition(code)

        return {
            code,
            message: candidate.message || definition.message,
            action: candidate.data?.action || definition.action,
            statusCode: candidate.statusCode ?? definition.statusCode
        }
    }

    return {
        code: 'EB_UNKNOWN',
        message: ENABLE_BANKING_ERROR_MESSAGES.EB_UNKNOWN,
        action: ENABLE_BANKING_ERROR_ACTIONS.EB_UNKNOWN,
        statusCode: candidate?.statusCode ?? 500
    }
}

/**
 * Convertit une EnableBankingError (ou une erreur métier) en erreur HTTP H3.
 * Les erreurs inconnues sont laissées telles quelles.
 */
export const toBankHttpError = (error: unknown): Error => {
    if (isEnableBankingError(error)) {
        return bankError(error.code, {
            statusCode: error.statusCode,
            retryAfterSec: error.retryAfterSeconds
        })
    }

    return error as Error
}
