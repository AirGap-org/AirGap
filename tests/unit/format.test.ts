import { describe, expect, it } from 'vitest'
import { formatCurrency, formatPercent, formatRate, formatSignedCurrency } from '~~/app/lib/format'

describe('format', () => {
    it('formate les montants en euros', () => {
        expect(formatCurrency(1234.5).replace(/\u202f|\u00a0/g, ' ')).toBe('1 234,50 €')
        expect(formatCurrency('12')).toContain('12,00')
        expect(formatCurrency(null)).toContain('0,00')
    })

    it('formate les montants signés', () => {
        expect(formatSignedCurrency(12.5)).toContain('+')
        expect(formatSignedCurrency(-12.5)).toContain('-')
        expect(formatSignedCurrency(-12.5).replace(/\u202f|\u00a0/g, ' ')).toBe('- 12,50 €')
    })

    it('formate les pourcentages et taux', () => {
        expect(formatPercent(12.34)).toBe('+12,3%')
        expect(formatPercent(-4)).toBe('-4%')
        expect(formatPercent(null)).toBe('-')
        expect(formatRate(42.6)).toBe('43 %')
    })
})
