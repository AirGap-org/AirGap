import { describe, expect, it } from 'vitest'
import { getBankFunnel, type BankFunnelQuery } from '../../scripts/bank-funnel-lib'

const successRows = [
    { event: 'wizard_opened', events: 12, users: 12, average_duration_ms: null },
    { event: 'credentials_saved', events: 10, users: 10, average_duration_ms: 120.4 },
    { event: 'verification_completed', events: 9, users: 8, average_duration_ms: 850.6 },
    { event: 'consent_started', events: 6, users: 4, average_duration_ms: null },
    { event: 'callback_completed', events: 4, users: 4, average_duration_ms: 2100 },
    { event: 'mapping_viewed', events: 4, users: 2, average_duration_ms: 40 },
    { event: 'sync_completed', events: 2, users: 1, average_duration_ms: 3200 }
]

const errorRows = [
    { event: 'verification_completed', errorCode: 'EB_UNAUTHORIZED', count: 3 },
    { event: 'callback_completed', errorCode: 'BANK_CONSENT_INVALID_STATE', count: 1 }
]

const createQuery = (calls: string[] = []): BankFunnelQuery => async (text) => {
    calls.push(text)

    return { rows: text.includes('"errorCode"') ? errorRows : successRows }
}

describe('funnel connexion bancaire', () => {
    it('calcule les conversions et les durées', async () => {
        const calls: string[] = []
        const summary = await getBankFunnel(createQuery(calls), {
            sinceDays: 7,
            now: new Date('2026-12-09T00:00:00Z')
        })

        expect(summary.sinceDays).toBe(7)
        expect(summary.since).toBe('2026-12-02T00:00:00.000Z')
        expect(summary.steps).toHaveLength(7)
        expect(summary.steps[0]).toMatchObject({
            event: 'wizard_opened',
            users: 12,
            events: 12,
            averageDurationMs: null,
            conversionFromPrevious: null
        })
        expect(summary.steps[1]).toMatchObject({
            event: 'credentials_saved',
            users: 10,
            events: 10,
            averageDurationMs: 120,
            conversionFromPrevious: 83.3
        })
        expect(summary.steps[2]).toMatchObject({
            event: 'verification_completed',
            users: 8,
            conversionFromPrevious: 80
        })
        expect(summary.steps[3]).toMatchObject({
            event: 'consent_started',
            users: 4,
            conversionFromPrevious: 50
        })
        expect(summary.steps[4].conversionFromPrevious).toBe(100)
        expect(summary.steps[5].conversionFromPrevious).toBe(50)
        expect(summary.steps[6].conversionFromPrevious).toBe(50)

        expect(summary.errors).toEqual([
            { event: 'verification_completed', errorCode: 'EB_UNAUTHORIZED', count: 3 },
            { event: 'callback_completed', errorCode: 'BANK_CONSENT_INVALID_STATE', count: 1 }
        ])
        expect(calls).toHaveLength(2)
    })

    it('borne la période et gère un funnel vide', async () => {
        const emptyQuery: BankFunnelQuery = async () => ({ rows: [] })

        const summary = await getBankFunnel(emptyQuery, { sinceDays: 999 })

        expect(summary.sinceDays).toBe(365)
        expect(summary.steps.every((step) => step.users === 0)).toBe(true)
        expect(summary.steps[0].conversionFromPrevious).toBeNull()
        expect(summary.steps[1].conversionFromPrevious).toBeNull()
        expect(summary.errors).toEqual([])
    })
})
