import { describe, expect, it } from 'vitest'
import { computeBudgetSpent } from '../../app/lib/budgetSpent'

const budget = {
    accountId: 'account-a',
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: '2026-11-30T23:59:59.999Z',
    categories: [{ id: 'category-1' }]
}

const transaction = (overrides: Record<string, unknown> = {}) => ({
    typeTransaction: 'depense',
    categoryId: 'category-1',
    accountId: 'account-a',
    date: '2026-11-12T00:00:00.000Z',
    amount: 10,
    ...overrides
})

describe('computeBudgetSpent', () => {
    it('additionne les dépenses du compte, de la catégorie et de la période', () => {
        expect(computeBudgetSpent(budget, [
            transaction({ amount: 10 }),
            transaction({ amount: '19.99' }),
            transaction({ date: '2026-11-30T23:59:59.999Z' })
        ])).toBeCloseTo(39.99)
    })

    it('ignore les revenus, autres catégories, autres comptes et hors période', () => {
        expect(computeBudgetSpent(budget, [
            transaction({ typeTransaction: 'revenu', amount: 100 }),
            transaction({ categoryId: 'category-2', amount: 100 }),
            transaction({ categoryId: null, amount: 100 }),
            transaction({ accountId: 'account-b', amount: 100 }),
            transaction({ date: '2026-10-31T23:59:59.999Z', amount: 100 }),
            transaction({ date: '2026-12-01T00:00:00.000Z', amount: 100 })
        ])).toBe(0)
    })

    it('retire une transaction du budget quand elle change de compte', () => {
        const moved = transaction({ accountId: 'account-b', amount: 42 })

        expect(computeBudgetSpent(budget, [moved])).toBe(0)
        expect(computeBudgetSpent(budget, [transaction({ amount: 42 })])).toBe(42)
    })

    it('renvoie 0 sans catégorie suivie', () => {
        expect(computeBudgetSpent({ ...budget, categories: [] }, [transaction()])).toBe(0)
        expect(computeBudgetSpent({ ...budget, categories: undefined }, [transaction()])).toBe(0)
    })
})
