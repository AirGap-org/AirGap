import { describe, expect, it } from 'vitest'
import type { H3Event } from 'h3'
import {
    checkRateLimit,
    consumeRateLimitAttempt,
    enforceRateLimit,
    rateLimitError,
    resetRateLimit
} from '#server/utils/rateLimit'

let scopeCounter = 0
const uniqueScope = (label: string) => `${label}-${++scopeCounter}-${Date.now()}`

const fakeEvent = () => ({
    res: { headers: new Headers() }
}) as unknown as H3Event

describe('rate limit', () => {
    it('bloque après le nombre de tentatives demandé', async () => {
        const scope = uniqueScope('quota')

        expect((await consumeRateLimitAttempt(scope, 'user', 3)).allowed).toBe(true)
        expect((await consumeRateLimitAttempt(scope, 'user', 3)).allowed).toBe(true)
        expect((await consumeRateLimitAttempt(scope, 'user', 3)).allowed).toBe(false)

        const check = await checkRateLimit(scope, 'user')
        expect(check.allowed).toBe(false)
        expect(check.retryAfterSec).toBeGreaterThan(0)
    })

    it('respecte la durée de verrouillage surchargée', async () => {
        const scope = uniqueScope('lockout')

        await consumeRateLimitAttempt(scope, 'user', 1, 2)
        const check = await checkRateLimit(scope, 'user')

        expect(check.allowed).toBe(false)
        expect(check.retryAfterSec).toBeLessThanOrEqual(120)
        expect(check.retryAfterSec).toBeGreaterThan(60)
    })

    it('pose Retry-After sur l’erreur 429 de enforceRateLimit', async () => {
        const scope = uniqueScope('enforce')
        const event = fakeEvent()

        await consumeRateLimitAttempt(scope, 'user', 1, 1)

        await expect(enforceRateLimit(scope, 'user', 1, { event })).rejects.toMatchObject({
            statusCode: 429
        })

        const retryAfter = event.res.headers.get('retry-after')
        expect(retryAfter).toBeTruthy()
        expect(Number(retryAfter)).toBeGreaterThan(0)
    })

    it('construit une erreur 429 avec un message personnalisé', () => {
        const event = fakeEvent()
        const error = rateLimitError(42, 'Trop de prédictions. Réessayez dans 42s.', event)

        expect(error).toMatchObject({ statusCode: 429 })
        expect(event.res.headers.get('retry-after')).toBe('42')
    })

    it('réinitialise complètement un scope', async () => {
        const scope = uniqueScope('reset')

        await consumeRateLimitAttempt(scope, 'user', 1)
        expect((await checkRateLimit(scope, 'user')).allowed).toBe(false)

        await resetRateLimit(scope, 'user')
        expect((await checkRateLimit(scope, 'user')).allowed).toBe(true)
    })
})
