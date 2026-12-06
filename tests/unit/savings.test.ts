import { describe, expect, it } from 'vitest'
import {
    buildInterestProjection,
    buildMonthlyFlows,
    buildSavingsEvolution,
    estimateAnnualInterest,
    signedMovement,
} from '../../app/lib/savings'

const transfer = (date: Date, amount: number, direction: 'in' | 'out') => ({
    typeTransaction: 'transfert',
    transferDirection: direction,
    amount,
    date,
})

describe('signedMovement', () => {
    it('crédite les virements entrants et débite les sortants', () => {
        expect(signedMovement(transfer(new Date(2026, 0, 1), 100, 'in'))).toBe(100)
        expect(signedMovement(transfer(new Date(2026, 0, 1), 100, 'out'))).toBe(-100)
    })

    it('applique la règle revenu / dépense hors virement', () => {
        expect(signedMovement({ typeTransaction: 'revenu', amount: '25', date: new Date() })).toBe(25)
        expect(signedMovement({ typeTransaction: 'depense', amount: '40', date: new Date() })).toBe(-40)
    })
})

describe('buildMonthlyFlows', () => {
    it('sépare versements et retraits par mois', () => {
        const flows = buildMonthlyFlows([
            transfer(new Date(2026, 0, 10), 200, 'in'),
            transfer(new Date(2026, 0, 20), 50, 'out'),
            transfer(new Date(2026, 5, 10), 300, 'in'),
            transfer(new Date(2025, 5, 10), 999, 'in'),
        ], 2026)

        expect(flows).toHaveLength(12)
        expect(flows[0]).toMatchObject({ label: 'janv.', deposits: 200, withdrawals: 50, net: 150 })
        expect(flows[5]).toMatchObject({ deposits: 300, withdrawals: 0, net: 300 })
        expect(flows[1]).toMatchObject({ deposits: 0, withdrawals: 0, net: 0 })
    })

    it('ignore les revenus et dépenses ordinaires', () => {
        const flows = buildMonthlyFlows([
            { typeTransaction: 'revenu', amount: 25, date: new Date(2026, 0, 5) },
            { typeTransaction: 'depense', amount: 10, date: new Date(2026, 0, 6) },
        ], 2026)

        expect(flows.every((month) => month.deposits === 0 && month.withdrawals === 0)).toBe(true)
    })
})

describe('buildSavingsEvolution', () => {
    it('reconstitue le solde de début d’année et suit les mouvements', () => {
        const evolution = buildSavingsEvolution([
            transfer(new Date(2026, 1, 10), 100, 'in'),
            transfer(new Date(2026, 2, 10), 40, 'out'),
            { typeTransaction: 'revenu', amount: 25, date: new Date(2025, 11, 31) },
        ], 60, 2026)

        expect(evolution[0]).toMatchObject({ label: 'Début', balance: 0 })
        expect(evolution[2]?.balance).toBe(100)
        expect(evolution[3]?.balance).toBe(60)
        expect(evolution.at(-1)?.balance).toBe(60)
    })
})

describe('buildInterestProjection', () => {
    it('cumule les intérêts simples mensuels', () => {
        const projection = buildInterestProjection(1200, 3)

        expect(projection).toHaveLength(12)
        expect(projection[0]?.interest).toBeCloseTo(3, 6)
        expect(projection.at(-1)?.interest).toBeCloseTo(36, 6)
        expect(estimateAnnualInterest(1200, 3)).toBeCloseTo(36, 6)
    })

    it('renvoie zéro sans taux', () => {
        const projection = buildInterestProjection(1200, 0)
        expect(projection.every((point) => point.interest === 0)).toBe(true)
    })
})
