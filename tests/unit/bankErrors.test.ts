import { afterEach, describe, expect, it } from 'vitest'
import { EnableBankingError } from '#server/utils/enableBanking'
import {
    bankError,
    enforceBankRateLimit,
    toBankErrorPayload
} from '#server/utils/bankErrors'
import { assertBankSyncEnabled, isBankSyncEnabled } from '#server/utils/bankFeature'

describe('toBankErrorPayload', () => {
    it('expose un code, un message et une action pour chaque erreur Enable Banking', () => {
        const payload = toBankErrorPayload(new EnableBankingError('EB_REDIRECT_MISSING'))

        expect(payload.code).toBe('EB_REDIRECT_MISSING')
        expect(payload.message).toContain('URL de redirection')
        expect(payload.action).toContain('redirect_urls')
        expect(payload.statusCode).toBe(400)
    })

    it('conserve le Retry-After et le statut upstream', () => {
        const payload = toBankErrorPayload(new EnableBankingError('EB_RATE_LIMITED', {
            upstreamStatus: 429,
            upstreamCode: 'ASPSP_RATE_LIMIT_EXCEEDED',
            retryAfterSeconds: 42
        }))

        expect(payload.code).toBe('EB_RATE_LIMITED')
        expect(payload.retryAfterSeconds).toBe(42)
        expect(payload.upstreamStatus).toBe(429)
        expect(payload.upstreamCode).toBe('ASPSP_RATE_LIMIT_EXCEEDED')
    })

    it('retombe sur EB_UNKNOWN pour une erreur inconnue', () => {
        const payload = toBankErrorPayload(new Error('boom'))

        expect(payload.code).toBe('EB_UNKNOWN')
        expect(payload.action).toContain('support')
    })
})

describe('bankError', () => {
    it('attache le code et l’action dans data', () => {
        const error = bankError('BANK_APP_ID_TAKEN') as Error & {
            statusCode: number
            data: { code: string, action: string }
        }

        expect(error.statusCode).toBe(409)
        expect(error.data.code).toBe('BANK_APP_ID_TAKEN')
        expect(error.data.action).toContain('App ID')
    })

    it('accepte un message de validation personnalisé', () => {
        const error = bankError('BANK_INVALID_INPUT', { message: 'App ID invalide' }) as Error & { message: string }

        expect(error.message).toBe('App ID invalide')
    })
})

describe('enforceBankRateLimit', () => {
    it('autorise 5 tentatives puis renvoie 429 avec un code métier', async () => {
        const scope = `test-${Date.now()}-${Math.random()}`
        const key = 'user-rate-limit'

        for (let attempt = 1; attempt <= 5; attempt += 1) {
            await expect(enforceBankRateLimit(scope, key, 5)).resolves.toBeUndefined()
        }

        await expect(enforceBankRateLimit(scope, key, 5)).rejects.toMatchObject({
            statusCode: 429,
            data: { code: 'BANK_RATE_LIMITED' }
        })
    })
})

describe('feature flag', () => {
    const original = process.env.NUXT_BANK_SYNC_ENABLED

    afterEach(() => {
        process.env.NUXT_BANK_SYNC_ENABLED = original
    })

    it('masque les routes quand le flag est désactivé', () => {
        process.env.NUXT_BANK_SYNC_ENABLED = 'false'

        expect(isBankSyncEnabled()).toBe(false)
        expect(() => assertBankSyncEnabled()).toThrowError()
    })

    it('expose les routes quand le flag est activé', () => {
        process.env.NUXT_BANK_SYNC_ENABLED = 'true'

        expect(isBankSyncEnabled()).toBe(true)
        expect(() => assertBankSyncEnabled()).not.toThrow()
    })
})
