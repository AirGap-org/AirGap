import { describe, expect, it } from 'vitest'
import { normalizeBankAspsps } from '#server/services/bank/aspsps.service'
import { isPopularBankName, sortBankAspsps, type BankAspsp } from '~~/shared/bank'
import { loadEnableBankingFixture } from '../helpers/enableBanking'

const fixture = (): unknown => loadEnableBankingFixture('aspsps-fr.json')

const bank = (name: string, overrides: Partial<BankAspsp> = {}): BankAspsp => ({
    name,
    country: 'FR',
    beta: false,
    psuTypes: ['personal'],
    maximumConsentValidityDays: 180,
    bic: null,
    ...overrides
})

describe('normalisation des banques Enable Banking', () => {
    it('normalise la fixture Sandbox', () => {
        const aspsps = normalizeBankAspsps(fixture())

        expect(aspsps.map((entry) => entry.name)).toEqual(['BBVA', 'Genome', 'Mock ASPSP'])
        expect(aspsps.every((entry) => entry.country === 'FR')).toBe(true)
        expect(aspsps.every((entry) => entry.maximumConsentValidityDays === 180)).toBe(true)
        expect(aspsps.find((entry) => entry.name === 'Genome')?.beta).toBe(true)
        expect(aspsps.find((entry) => entry.name === 'BBVA')?.bic).toBe('BBVAFRPPXXX')
    })

    it('ignore les entrées invalides et déduplique', () => {
        const aspsps = normalizeBankAspsps({
            aspsps: [
                { name: 'Banque A', country: 'FR' },
                { name: 'Banque A', country: 'FR' },
                { name: '', country: 'FR' },
                { name: 'Banque B', country: 'FRA' },
                { name: 'Banque C', country: 'BE', maximum_consent_validity: 0 }
            ]
        })

        expect(aspsps.map((entry) => entry.name)).toEqual(['Banque A', 'Banque C'])
        expect(aspsps[1]?.maximumConsentValidityDays).toBeNull()
        expect(aspsps[1]?.psuTypes).toEqual([])
    })

    it('tolère une réponse vide ou inattendue', () => {
        expect(normalizeBankAspsps(null)).toEqual([])
        expect(normalizeBankAspsps({})).toEqual([])
        expect(normalizeBankAspsps({ aspsps: 'nope' })).toEqual([])
    })
})

describe('tri et banques populaires', () => {
    it('reconnaît les banques populaires sans tenir compte des accents', () => {
        expect(isPopularBankName('BNP Paribas')).toBe(true)
        expect(isPopularBankName('credit agricole')).toBe(true)
        expect(isPopularBankName('Genome')).toBe(false)
    })

    it('place les banques populaires devant', () => {
        const sorted = sortBankAspsps([
            bank('Genome'),
            bank('Crédit Agricole'),
            bank('BBVA'),
            bank('BNP Paribas')
        ])

        expect(sorted.slice(0, 2).map((entry) => entry.name)).toEqual(['BNP Paribas', 'Crédit Agricole'])
        expect(sorted.slice(2).map((entry) => entry.name)).toEqual(['BBVA', 'Genome'])
    })
})
