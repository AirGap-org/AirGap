import crypto from 'node:crypto'
import { EnableBankingError } from './enableBanking'

/**
 * Primitives du flux de consentement PSD2.
 *
 * Le state brut ne quitte jamais le serveur : seule son empreinte SHA-256 est
 * persistée. Ce module ne fait aucun accès base ni réseau.
 */

/** 32 octets aléatoires, soit 64 caractères hexadécimaux. */
export const BANK_AUTH_STATE_BYTES = 32
export const BANK_AUTH_STATE_PATTERN = /^[0-9a-f]{64}$/

export const generateBankAuthState = (): string =>
    crypto.randomBytes(BANK_AUTH_STATE_BYTES).toString('hex')

export const hashBankAuthState = (state: string): string =>
    crypto.createHash('sha256').update(state, 'utf8').digest('hex')

export const isValidBankAuthState = (value: unknown): value is string =>
    typeof value === 'string' && BANK_AUTH_STATE_PATTERN.test(value)

/** Normalise une query string H3 (valeur simple ou tableau) en chaîne non vide. */
export const firstQueryValue = (value: unknown): string | undefined => {
    if (Array.isArray(value)) return firstQueryValue(value[0])
    if (typeof value !== 'string') return undefined

    const trimmed = value.trim()

    return trimmed ? trimmed : undefined
}

/** Codes d'erreur produits par le retour d'autorisation de la banque. */
export type BankCallbackErrorCode =
    | 'BANK_CONSENT_CANCELLED'
    | 'EB_CONSENT_EXPIRED'
    | 'EB_BANK_ERROR'
    | 'EB_UNKNOWN'

/**
 * Traduit les paramètres `error` / `error_description` du callback Enable
 * Banking en code métier AirGap. Un `access_denied` accompagné de
 * « Cancelled by user » est un abandon volontaire, pas une panne.
 */
export const mapBankCallbackError = (
    error: string | undefined,
    _description?: string
): BankCallbackErrorCode | null => {
    if (!error) return null

    const normalized = error.trim().toLowerCase()

    // « access_denied » couvre aussi le cas « Cancelled by user » : c'est un
    // abandon explicite du consentement, pas une panne de la banque.
    if (normalized === 'access_denied') return 'BANK_CONSENT_CANCELLED'
    if (normalized === 'invalid_request') return 'EB_CONSENT_EXPIRED'
    if (normalized === 'server_error' || normalized === 'temporarily_unavailable') return 'EB_BANK_ERROR'

    return 'EB_UNKNOWN'
}

/**
 * Valide l'URL d'autorisation renvoyée par Enable Banking.
 *
 * On refuse tout ce qui n'est pas HTTP(S) ou qui embarque des identifiants,
 * pour éviter qu'une réponse upstream compromise ne devienne une redirection
 * dangereuse. Le host n'est pas restreint : il dépend de l'environnement
 * Enable Banking (Sandbox, production, ASPSP).
 */
export const parseBankAuthorizationUrl = (value: unknown): string => {
    if (typeof value !== 'string' || !value.trim()) {
        throw new EnableBankingError('EB_UNKNOWN')
    }

    let url: URL
    try {
        url = new URL(value.trim())
    } catch {
        throw new EnableBankingError('EB_UNKNOWN')
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new EnableBankingError('EB_UNKNOWN')
    }

    if (url.username || url.password) {
        throw new EnableBankingError('EB_UNKNOWN')
    }

    return url.toString()
}
