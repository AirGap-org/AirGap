import { describe, expect, it } from 'vitest'
import {
    applyViewFilters,
    BUILTIN_TRANSACTION_VIEWS,
    countActiveFilters,
    createDefaultFilters,
    filtersToQuery,
    filterTransactions,
    parseFiltersFromQuery,
    resolvePeriodBounds,
} from '../../app/lib/transactionFilters'

const transaction = (overrides: Record<string, unknown> = {}) => ({
    id: 'tx',
    amount: 10,
    date: new Date(2026, 2, 15),
    typeTransaction: 'depense',
    description: 'Courses',
    category: 'Alimentation',
    categoryId: 'cat-food',
    accountName: 'Courant',
    ...overrides,
})

describe('parseFiltersFromQuery / filtersToQuery', () => {
    it('relit les filtres depuis l’URL', () => {
        const filters = parseFiltersFromQuery({
            type: 'depense',
            period: 'custom',
            from: '2026-03-01',
            to: '2026-03-31',
            category: 'cat-food,none',
            min: '20',
            max: '200',
        })

        expect(filters).toEqual({
            type: 'depense',
            period: 'custom',
            from: '2026-03-01',
            to: '2026-03-31',
            categoryIds: ['cat-food', 'none'],
            minAmount: 20,
            maxAmount: 200,
        })
    })

    it('ignore les valeurs invalides', () => {
        const filters = parseFiltersFromQuery({
            type: 'inconnu',
            period: 'semaine',
            from: 'pas-une-date',
            min: '-5',
        })

        expect(filters).toEqual(createDefaultFilters())
    })

    it('ne sérialise que les filtres actifs', () => {
        expect(filtersToQuery(createDefaultFilters())).toEqual({})

        const filters = {
            ...createDefaultFilters(),
            type: 'revenu' as const,
            period: 'custom' as const,
            from: '2026-01-01',
            to: '2026-01-31',
            categoryIds: ['cat-a'],
            minAmount: 0,
            maxAmount: 50,
        }

        expect(filtersToQuery(filters)).toEqual({
            type: 'revenu',
            period: 'custom',
            from: '2026-01-01',
            to: '2026-01-31',
            category: 'cat-a',
            min: '0',
            max: '50',
        })
    })
})

describe('resolvePeriodBounds', () => {
    const now = new Date(2026, 4, 18)

    it('borne le mois courant', () => {
        const bounds = resolvePeriodBounds('month', '', '', now)
        expect(new Date(bounds.start!).getMonth()).toBe(4)
        expect(new Date(bounds.end!).getMonth()).toBe(5)
    })

    it('borne le trimestre courant', () => {
        const bounds = resolvePeriodBounds('quarter', '', '', now)
        expect(new Date(bounds.start!).getMonth()).toBe(3)
        expect(new Date(bounds.end!).getMonth()).toBe(6)
    })

    it('borne l’année courante', () => {
        const bounds = resolvePeriodBounds('year', '', '', now)
        expect(new Date(bounds.start!).getFullYear()).toBe(2026)
        expect(new Date(bounds.end!).getFullYear()).toBe(2027)
    })

    it('inclut le dernier jour d’une période personnalisée', () => {
        const bounds = resolvePeriodBounds('custom', '2026-03-01', '2026-03-31')
        expect(new Date(bounds.end!).getDate()).toBe(1)
        expect(new Date(bounds.end!).getMonth()).toBe(3)
    })
})

describe('filterTransactions', () => {
    const now = new Date(2026, 2, 20)
    const transactions = [
        transaction({ id: 'food', amount: 12, categoryId: 'cat-food', description: 'Boulangerie' }),
        transaction({ id: 'rent', amount: 800, categoryId: 'cat-home', description: 'Loyer', typeTransaction: 'depense' }),
        transaction({ id: 'salary', amount: 2400, categoryId: 'cat-salary', description: 'Salaire', typeTransaction: 'revenu' }),
        transaction({ id: 'unknown', amount: 5, categoryId: null, category: '', description: 'Divers' }),
        transaction({ id: 'older', amount: 30, date: new Date(2026, 1, 10), categoryId: 'cat-food', description: 'Ancien achat' }),
    ]

    it('filtre par type et recherche', () => {
        const filters = { ...createDefaultFilters(), type: 'revenu' as const }
        expect(filterTransactions(transactions, filters, '').map((t) => t.id)).toEqual(['salary'])

        expect(filterTransactions(transactions, createDefaultFilters(), 'loyer').map((t) => t.id)).toEqual(['rent'])
    })

    it('filtre par période courante', () => {
        const filters = { ...createDefaultFilters(), period: 'month' as const }
        const ids = filterTransactions(transactions, filters, '', now).map((t) => t.id)
        expect(ids).not.toContain('older')
        expect(ids).toContain('food')
    })

    it('filtre par catégories et non catégorisées', () => {
        const filters = { ...createDefaultFilters(), categoryIds: ['cat-food', 'none'] }
        const ids = filterTransactions(transactions, filters, '', now).map((t) => t.id)
        expect(ids).toEqual(['food', 'unknown', 'older'])
    })

    it('filtre par montant minimum et maximum', () => {
        const filters = { ...createDefaultFilters(), minAmount: 10, maxAmount: 100 }
        const ids = filterTransactions(transactions, filters, '', now).map((t) => t.id)
        expect(ids).toEqual(['food', 'older'])
    })
})

describe('countActiveFilters / applyViewFilters', () => {
    it('compte les filtres actifs', () => {
        expect(countActiveFilters(createDefaultFilters())).toBe(0)
        expect(countActiveFilters({
            ...createDefaultFilters(),
            type: 'depense',
            period: 'month',
            categoryIds: ['cat-a', 'cat-b'],
            minAmount: 10,
        })).toBe(5)
    })

    it('applique une vue intégrée en repartant des valeurs par défaut', () => {
        const view = BUILTIN_TRANSACTION_VIEWS.find((item) => item.id === 'builtin-uncategorized')!
        const filters = applyViewFilters(view)
        expect(filters).toMatchObject({
            type: 'all',
            period: 'all',
            categoryIds: ['none'],
        })
    })
})
