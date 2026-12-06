import { describe, expect, it } from 'vitest'
import { buildBalanceSeries, buildIncomeExpenseSeries, buildPeriodBalanceSeries } from '../../app/lib/dashboardSeries'

const transaction = (
    date: Date,
    amount: number,
    typeStr: 'income' | 'expense'
) => ({ date, amount, typeStr })

const transfer = (
    date: Date,
    amount: number,
    direction: 'in' | 'out'
) => ({ date, amount, typeStr: direction === 'in' ? 'transfer-in' : 'transfer-out' })

describe('buildIncomeExpenseSeries', () => {
    it('agrège revenus et dépenses par mois sur une année', () => {
        const series = buildIncomeExpenseSeries([
            transaction(new Date(2026, 0, 15), 100, 'income'),
            transaction(new Date(2026, 0, 20), 30, 'expense'),
            transaction(new Date(2026, 2, 5), 50, 'expense')
        ], 'year', 2026, 1, 1)

        expect(series).toHaveLength(2)
        expect(series[0]).toMatchObject({ income: 100, expense: 30 })
        expect(series[1]).toMatchObject({ income: 0, expense: 50 })
    })

    it('limite le trimestre aux trois mois concernés', () => {
        const series = buildIncomeExpenseSeries([
            transaction(new Date(2026, 3, 10), 80, 'income'),
            transaction(new Date(2026, 5, 10), 20, 'expense'),
            transaction(new Date(2026, 6, 10), 999, 'income')
        ], 'quarter', 2026, 1, 2)

        expect(series).toHaveLength(2)
        expect(series[0]).toMatchObject({ income: 80, expense: 0 })
        expect(series[1]).toMatchObject({ income: 0, expense: 20 })
    })

    it('agrège par jour sur un mois et ignore les autres mois', () => {
        const series = buildIncomeExpenseSeries([
            transaction(new Date(2026, 10, 12), 40, 'expense'),
            transaction(new Date(2026, 10, 12), 10, 'expense'),
            transaction(new Date(2026, 10, 13), 90, 'income'),
            transaction(new Date(2026, 11, 1), 999, 'income')
        ], 'month', 2026, 11, 4)

        expect(series).toHaveLength(2)
        expect(series[0]).toMatchObject({ income: 0, expense: 50 })
        expect(series[1]).toMatchObject({ income: 90, expense: 0 })
    })

    it('ignore les virements entre comptes', () => {
        const series = buildIncomeExpenseSeries([
            transaction(new Date(2026, 0, 15), 100, 'income'),
            transfer(new Date(2026, 0, 16), 500, 'out'),
            transfer(new Date(2026, 0, 16), 500, 'in')
        ], 'year', 2026, 1, 1)

        expect(series).toHaveLength(1)
        expect(series[0]).toMatchObject({ income: 100, expense: 0 })
    })
})

describe('buildBalanceSeries', () => {
    it('part du solde initial et applique les mouvements dans l’ordre', () => {
        const series = buildBalanceSeries([
            transaction(new Date(2026, 1, 10), 40, 'expense'),
            transaction(new Date(2026, 0, 15), 100, 'income')
        ], 1000, 2026)

        expect(series).toHaveLength(3)
        expect(series[0]?.balance).toBe(1000)
        expect(series[1]?.balance).toBe(1100)
        expect(series[2]?.balance).toBe(1060)
    })

    it('renvoie une série vide sans mouvement ni solde initial', () => {
        expect(buildBalanceSeries([], 0, 2026)).toEqual([])
    })

    it('ignore les mouvements d’une autre année dans les points', () => {
        const series = buildBalanceSeries([
            transaction(new Date(2025, 5, 1), 200, 'income'),
            transaction(new Date(2026, 0, 5), 50, 'expense')
        ], 100, 2026)

        expect(series).toHaveLength(2)
        expect(series[0]?.balance).toBe(100)
        expect(series[1]?.balance).toBe(250)
    })
})

describe('buildPeriodBalanceSeries', () => {
    it('suit le solde jour par jour sur un mois', () => {
        const series = buildPeriodBalanceSeries([
            transaction(new Date(2026, 2, 10), 40, 'expense'),
            transaction(new Date(2026, 2, 15), 100, 'income')
        ], 1000, 'month', 2026, 3, 1)

        expect(series.map((point) => point.balance)).toEqual([1000, 960, 1060])
        expect(series[0]?.dateLabel).toBe('Début')
    })

    it('suit le solde mois par mois sur un trimestre', () => {
        const series = buildPeriodBalanceSeries([
            transaction(new Date(2026, 3, 10), 80, 'income'),
            transaction(new Date(2026, 4, 10), 20, 'expense')
        ], 500, 'quarter', 2026, 6, 2)

        expect(series.map((point) => point.balance)).toEqual([500, 580, 560])
    })

    it('ignore les mouvements hors de la période', () => {
        const series = buildPeriodBalanceSeries([
            transaction(new Date(2026, 2, 10), 40, 'expense'),
            transaction(new Date(2026, 5, 10), 999, 'income')
        ], 100, 'month', 2026, 3, 1)

        expect(series.map((point) => point.balance)).toEqual([100, 60])
    })

    it('applique les virements selon leur sens', () => {
        const series = buildPeriodBalanceSeries([
            transfer(new Date(2026, 2, 10), 200, 'out'),
            transfer(new Date(2026, 2, 11), 200, 'in')
        ], 1000, 'month', 2026, 3, 1)

        expect(series.map((point) => point.balance)).toEqual([1000, 800, 1000])
    })
})
