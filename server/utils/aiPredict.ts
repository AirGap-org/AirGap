import { useRuntimeConfig } from '#imports'

export const DEFAULT_AI_PREDICT_MAX_ATTEMPTS = 120
export const DEFAULT_AI_PREDICT_LOCKOUT_MINUTES = 15

/**
 * Résout l'URL du service de prédiction IA.
 *
 * Il n'y a volontairement aucun fallback public : en production le service
 * n'est joignable que sur le réseau Docker interne (`http://airgap-ai:8000`).
 * Une URL vide signifie « IA non configurée » et doit désactiver les appels
 * réseau plutôt que de tomber sur un hôte mort.
 */
export const resolveAiPredictUrl = (value?: string | null, legacyValue?: string | null): string =>
    (value || legacyValue || '').trim()

export const getAiPredictUrl = (): string => {
    const config = useRuntimeConfig()
    // `AIRGAP_AI_PREDICT_URL` est l'ancienne variable posée par le compose :
    // elle reste lue pour ne pas casser une instance existante, mais la
    // surcharge officielle au runtime est `NUXT_AI_PREDICT_URL`.
    return resolveAiPredictUrl(config.ai?.predictUrl, process.env.AIRGAP_AI_PREDICT_URL)
}

/** Quota de prédictions par utilisateur et par fenêtre (runtime, sans rebuild). */
export const resolveAiPredictMaxAttempts = (value?: number | string | null): number => {
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed > 0
        ? Math.floor(parsed)
        : DEFAULT_AI_PREDICT_MAX_ATTEMPTS
}

/** Durée du verrouillage après dépassement du quota, en minutes. */
export const resolveAiPredictLockoutMinutes = (value?: number | string | null): number => {
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed > 0
        ? parsed
        : DEFAULT_AI_PREDICT_LOCKOUT_MINUTES
}
