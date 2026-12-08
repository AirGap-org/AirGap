import { describe, expect, it } from 'vitest'
import { getBankConsentStatus } from '~~/shared/bank'

const DAY_MS = 24 * 60 * 60 * 1000

describe('getBankConsentStatus', () => {
    const now = new Date('2026-12-08T12:00:00.000Z')

    it('renvoie null sans consentement', () => {
        expect(getBankConsentStatus(null, now)).toBeNull()
        expect(getBankConsentStatus(undefined, now)).toBeNull()
    })

    it('renvoie null pour une date invalide', () => {
        expect(getBankConsentStatus('pas-une-date', now)).toBeNull()
    })

    it('signale un consentement expiré', () => {
        expect(getBankConsentStatus(new Date(now.getTime() - DAY_MS), now)).toBe('expired')
    })

    it('signale un consentement qui expire dans 7 jours ou moins', () => {
        expect(getBankConsentStatus(new Date(now.getTime() + 7 * DAY_MS), now)).toBe('soon')
        expect(getBankConsentStatus(new Date(now.getTime() + 3 * DAY_MS), now)).toBe('soon')
    })

    it('signale un consentement valide au-delà de 7 jours', () => {
        expect(getBankConsentStatus(new Date(now.getTime() + 8 * DAY_MS), now)).toBe('ok')
        expect(getBankConsentStatus(new Date(now.getTime() + 90 * DAY_MS), now)).toBe('ok')
    })

    it('accepte une date ISO', () => {
        expect(getBankConsentStatus(new Date(now.getTime() + 30 * DAY_MS).toISOString(), now)).toBe('ok')
    })
})
