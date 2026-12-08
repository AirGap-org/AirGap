import { describe, expect, it } from 'vitest'
import { BANK_EXPIRATION_WARNING_DAYS, getBankConsentStatus } from '~~/shared/bank'

const DAY_MS = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-08T12:00:00.000Z')

describe('statut d’expiration du consentement bancaire', () => {
    it('ne renvoie rien sans date exploitable', () => {
        expect(getBankConsentStatus(null, NOW)).toBeNull()
        expect(getBankConsentStatus(undefined, NOW)).toBeNull()
        expect(getBankConsentStatus('pas-une-date', NOW)).toBeNull()
    })

    it('signale un consentement expiré', () => {
        expect(getBankConsentStatus(new Date(NOW.getTime() - 1), NOW)).toBe('expired')
        expect(getBankConsentStatus(NOW, NOW)).toBe('expired')
    })

    it('affiche le bandeau à partir de 7 jours restants', () => {
        const exactlySevenDays = new Date(NOW.getTime() + BANK_EXPIRATION_WARNING_DAYS * DAY_MS)
        const justAfter = new Date(exactlySevenDays.getTime() + 1)
        const justBefore = new Date(exactlySevenDays.getTime() - 1)

        expect(getBankConsentStatus(exactlySevenDays, NOW)).toBe('soon')
        expect(getBankConsentStatus(justBefore, NOW)).toBe('soon')
        expect(getBankConsentStatus(justAfter, NOW)).toBe('ok')
    })

    it('accepte une date sérialisée', () => {
        const validUntil = new Date(NOW.getTime() + 30 * DAY_MS)

        expect(getBankConsentStatus(validUntil.toISOString(), NOW)).toBe('ok')
    })
})
