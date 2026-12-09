import type { H3Event } from 'h3'
import { getRequestURL, sendRedirect } from 'h3'
import { useRuntimeConfig } from '#imports'
import { bankError, type BankErrorCode } from '#server/utils/bankErrors'
import {
    BANK_CALLBACK_PATH,
    BANK_UI_ERROR_PARAM,
    BANK_UI_PATH,
    BANK_UI_STEP_PARAM,
    type BankUiStep
} from '~~/shared/bank'

export { BANK_CALLBACK_PATH }

/**
 * Feature flag de la connexion bancaire.
 *
 * La valeur runtime `bankSync.enabled` (issue de NUXT_BANK_SYNC_ENABLED) est
 * prioritaire ; on retombe sur la variable d'environnement pour les tests
 * unitaires qui n'ont pas de runtimeConfig complet.
 */
export const isBankSyncEnabled = (): boolean => {
    const config = useRuntimeConfig()
    const runtimeValue = (config as { bankSync?: { enabled?: unknown } }).bankSync?.enabled

    if (typeof runtimeValue === 'boolean') return runtimeValue

    return process.env.NUXT_BANK_SYNC_ENABLED === 'true'
}

/** Masque toutes les routes bancaires quand la fonctionnalité est désactivée. */
export const assertBankSyncEnabled = (): void => {
    if (isBankSyncEnabled()) return

    throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'Fonctionnalité indisponible'
    })
}

/**
 * URL publique de l'instance, utilisée pour construire le callback.
 *
 * En production, NUXT_PUBLIC_APP_URL doit être défini : se fier à l'origine de
 * la requête derrière un proxy peut produire une URL de redirection erronée.
 */
export const getPublicAppUrl = (event: H3Event): string => {
    const config = useRuntimeConfig()
    const configured = String((config.public as { appUrl?: unknown })?.appUrl ?? '').trim()
    const candidate = configured || getRequestURL(event).origin

    try {
        const url = new URL(candidate)

        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
            throw new Error('Protocole non supporté')
        }

        return url.origin
    } catch {
        throw bankError('BANK_APP_URL_INVALID')
    }
}

export const getBankRedirectUrl = (event: H3Event): string =>
    new URL(BANK_CALLBACK_PATH, getPublicAppUrl(event)).toString()

/**
 * Surcharge optionnelle de l'API Enable Banking.
 *
 * Vide en production : le client utilise l'URL officielle. Utile pour les
 * tests E2E (mock HTTP local) et un environnement Sandbox intermédiaire.
 */
export const getBankApiBaseUrl = (): string | undefined => {
    const config = useRuntimeConfig()
    const configured = String(
        (config as { bankSync?: { apiBaseUrl?: unknown } }).bankSync?.apiBaseUrl ?? ''
    ).trim()

    if (!configured) return undefined

    try {
        const url = new URL(configured)

        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
            throw new Error('Protocole non supporté')
        }

        return url.origin
    } catch {
        throw bankError('BANK_API_URL_INVALID')
    }
}

/** Construit le retour vers l'UI du wizard (chemin relatif, jamais externe). */
export const buildBankUiLocation = (options: { step: BankUiStep, error?: BankErrorCode }): string => {
    const params = new URLSearchParams()
    params.set(BANK_UI_STEP_PARAM, options.step)

    if (options.error) params.set(BANK_UI_ERROR_PARAM, options.error)

    return `${BANK_UI_PATH}?${params.toString()}`
}

export const redirectBankUi = (
    event: H3Event,
    options: { step: BankUiStep, error?: BankErrorCode }
): Promise<void> => sendRedirect(event, buildBankUiLocation(options), 302)
