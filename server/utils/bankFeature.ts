import type { H3Event } from 'h3'
import { getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'
import { bankError } from '#server/utils/bankErrors'

/** Chemin exact du callback PSD2 (doit être enregistré tel quel dans Enable Banking). */
export const BANK_CALLBACK_PATH = '/api/bank/enablebanking/callback'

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
