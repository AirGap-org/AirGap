import { describe, expect, it } from 'vitest'
import { apiErrorStatus, readAiErrorMessage } from '../../app/lib/aiErrors'

const fetchError = (status: number, options: { data?: unknown; retryAfter?: string } = {}) => ({
    statusCode: status,
    data: options.data,
    response: {
        status,
        headers: new Headers(options.retryAfter ? { 'retry-after': options.retryAfter } : {})
    }
})

describe('erreurs de catégorisation IA', () => {
    it('lit le code HTTP depuis statusCode ou response.status', () => {
        expect(apiErrorStatus(fetchError(429))).toBe(429)
        expect(apiErrorStatus({ statusCode: 503 })).toBe(503)
        expect(apiErrorStatus({ response: { status: 502 } })).toBe(502)
        expect(apiErrorStatus(null)).toBe(0)
    })

    it('affiche le message serveur du 429 (avec le délai)', () => {
        const error = fetchError(429, { data: { message: 'Trop de prédictions. Réessayez dans 841s.' } })
        expect(readAiErrorMessage(error)).toBe('Trop de prédictions. Réessayez dans 841s.')
    })

    it('reconstruit le message 429 depuis Retry-After si le corps est vide', () => {
        expect(readAiErrorMessage(fetchError(429, { retryAfter: '841' })))
            .toBe('Trop de prédictions. Réessayez dans 841s.')
    })

    it('a un message dédié pour 502 et 503', () => {
        expect(readAiErrorMessage(fetchError(502))).toContain('indisponible')
        expect(readAiErrorMessage(fetchError(503))).toContain('désactivé')
    })

    it('ne prétend pas qu’aucune catégorie n’a été trouvée sur une erreur inconnue', () => {
        expect(readAiErrorMessage({ data: { message: 'Erreur interne' } })).toBe('Erreur interne')
        expect(readAiErrorMessage(undefined)).toBe('La catégorisation IA a échoué.')
    })
})
