export type ApiErrorLike = {
    statusCode?: number
    status?: number
    data?: {
        message?: unknown
        retryAfterSec?: unknown
    } | null
    response?: {
        status?: number
        headers?: {
            get?: (name: string) => string | null
        }
    } | null
}

/** Code HTTP d'une erreur `$fetch` (ofetch) ou d'une erreur réseau. */
export function apiErrorStatus(error: ApiErrorLike | null | undefined): number {
    const status = error?.statusCode ?? error?.status ?? error?.response?.status ?? 0
    return Number(status) || 0
}

/**
 * Message lisible pour une erreur de catégorisation IA.
 *
 * Les 429, 502 et 503 ont chacun un message dédié : l'utilisateur doit savoir
 * s'il est rate-limité (avec le délai), si le service est tombé ou s'il est
 * simplement désactivé.
 */
export function readAiErrorMessage(error: ApiErrorLike | null | undefined): string {
    const status = apiErrorStatus(error)
    const serverMessage = typeof error?.data?.message === 'string' ? error.data.message : ''
    const retryAfter = Number(
        error?.data?.retryAfterSec ?? error?.response?.headers?.get?.('retry-after') ?? 0
    )

    if (status === 429) {
        if (serverMessage) return serverMessage
        return retryAfter
            ? `Trop de prédictions. Réessayez dans ${retryAfter}s.`
            : 'Trop de prédictions. Réessayez plus tard.'
    }

    if (status === 502) return 'Le service IA est indisponible. Réessayez plus tard.'
    if (status === 503) return 'Le service de prédiction IA est désactivé.'
    return serverMessage || 'La catégorisation IA a échoué.'
}
