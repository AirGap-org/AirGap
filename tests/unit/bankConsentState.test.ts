import { describe, expect, it } from 'vitest'
import {
    firstQueryValue,
    generateBankAuthState,
    hashBankAuthState,
    isValidBankAuthState,
    mapBankCallbackError,
    parseBankAuthorizationUrl
} from '#server/utils/bankConsent'

describe('state de consentement bancaire', () => {
    it('génère 32 octets aléatoires en hexadécimal', () => {
        const first = generateBankAuthState()
        const second = generateBankAuthState()

        expect(first).toMatch(/^[0-9a-f]{64}$/)
        expect(second).toMatch(/^[0-9a-f]{64}$/)
        expect(first).not.toBe(second)
    })

    it('hache le state en SHA-256 hexadécimal', () => {
        const state = generateBankAuthState()
        const hash = hashBankAuthState(state)

        expect(hash).toMatch(/^[0-9a-f]{64}$/)
        expect(hash).toBe(hashBankAuthState(state))
        expect(hash).not.toBe(state)
    })

    it('refuse un state mal formé', () => {
        expect(isValidBankAuthState(undefined)).toBe(false)
        expect(isValidBankAuthState(42)).toBe(false)
        expect(isValidBankAuthState('trop-court')).toBe(false)
        expect(isValidBankAuthState('A'.repeat(64))).toBe(false)
        expect(isValidBankAuthState('a'.repeat(64))).toBe(true)
    })
})

describe('mapBankCallbackError', () => {
    it('ne renvoie rien sans paramètre error', () => {
        expect(mapBankCallbackError(undefined)).toBeNull()
    })

    it('traduit un abandon utilisateur', () => {
        expect(mapBankCallbackError('access_denied', 'Cancelled by user')).toBe('BANK_CONSENT_CANCELLED')
    })

    it('traduit une demande expirée', () => {
        expect(mapBankCallbackError('invalid_request')).toBe('EB_CONSENT_EXPIRED')
    })

    it('traduit une erreur de la banque', () => {
        expect(mapBankCallbackError('server_error')).toBe('EB_BANK_ERROR')
        expect(mapBankCallbackError('temporarily_unavailable')).toBe('EB_BANK_ERROR')
    })

    it('retombe sur une erreur inconnue', () => {
        expect(mapBankCallbackError('something_else')).toBe('EB_UNKNOWN')
    })
})

describe('parseBankAuthorizationUrl', () => {
    it('accepte une URL HTTPS Enable Banking', () => {
        expect(parseBankAuthorizationUrl('https://tilisy-sandbox.enablebanking.com/ais/start?sessionid=1'))
            .toBe('https://tilisy-sandbox.enablebanking.com/ais/start?sessionid=1')
    })

    it('refuse les protocoles dangereux', () => {
        expect(() => parseBankAuthorizationUrl('javascript:alert(1)')).toThrow()
        expect(() => parseBankAuthorizationUrl('data:text/html,test')).toThrow()
    })

    it('refuse une URL avec identifiants ou malformée', () => {
        expect(() => parseBankAuthorizationUrl('https://user:pass@example.com')).toThrow()
        expect(() => parseBankAuthorizationUrl('pas-une-url')).toThrow()
        expect(() => parseBankAuthorizationUrl(null)).toThrow()
    })
})

describe('firstQueryValue', () => {
    it('normalise les tableaux et les chaînes vides', () => {
        expect(firstQueryValue(['valeur', 'autre'])).toBe('valeur')
        expect(firstQueryValue('  valeur  ')).toBe('valeur')
        expect(firstQueryValue('')).toBeUndefined()
        expect(firstQueryValue(undefined)).toBeUndefined()
        expect(firstQueryValue(42)).toBeUndefined()
    })
})
