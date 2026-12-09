import {
    BANK_FUNNEL_STEPS,
    type BankEventName
} from '../shared/bank'

export type BankFunnelQuery = (
    text: string,
    values?: unknown[]
) => Promise<{ rows: Array<Record<string, unknown>> }>

export type BankFunnelStep = {
    event: BankEventName
    users: number
    events: number
    averageDurationMs: number | null
    /** Pourcentage d'utilisateurs de l'étape précédente, null pour la première. */
    conversionFromPrevious: number | null
}

export type BankFunnelError = {
    event: string
    errorCode: string
    count: number
}

export type BankFunnelSummary = {
    since: string
    sinceDays: number
    steps: BankFunnelStep[]
    errors: BankFunnelError[]
}

const toNumber = (value: unknown): number => {
    const parsed = typeof value === 'number' ? value : Number(value)

    return Number.isFinite(parsed) ? parsed : 0
}

const toDuration = (value: unknown): number | null => {
    if (value === null || value === undefined) return null

    const parsed = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(parsed) || parsed < 0) return null

    return Math.round(parsed)
}

/**
 * Agrège le funnel de la connexion bancaire.
 *
 * Ne lit que des événements non sensibles (événement, issue, durée, code
 * d'erreur) : aucune donnée bancaire ou personnelle n'est retournée.
 */
export const getBankFunnel = async (
    query: BankFunnelQuery,
    options: { sinceDays?: number, now?: Date } = {}
): Promise<BankFunnelSummary> => {
    const sinceDays = Math.min(Math.max(Math.trunc(options.sinceDays ?? 30), 1), 365)
    const now = options.now ?? new Date()
    const since = new Date(now.getTime() - sinceDays * 24 * 60 * 60 * 1000)

    const { rows } = await query(`
        SELECT
            "event",
            count(*) FILTER (WHERE "outcome" = 'success')::int AS events,
            count(DISTINCT "userId") FILTER (WHERE "outcome" = 'success')::int AS users,
            avg("durationMs") FILTER (WHERE "outcome" = 'success') AS average_duration_ms
        FROM "bankEvents"
        WHERE "createdAt" >= $1
        GROUP BY "event"
    `, [since])

    const byEvent = new Map(rows.map((row) => [String(row.event), row]))

    let previousUsers: number | null = null
    const steps: BankFunnelStep[] = BANK_FUNNEL_STEPS.map((event) => {
        const row = byEvent.get(event)
        const users = toNumber(row?.users)
        const events = toNumber(row?.events)
        const conversionFromPrevious = previousUsers === null || previousUsers === 0
            ? null
            : Math.round((users / previousUsers) * 1000) / 10

        previousUsers = users

        return {
            event,
            users,
            events,
            averageDurationMs: toDuration(row?.average_duration_ms),
            conversionFromPrevious
        }
    })

    const errorResult = await query(`
        SELECT "event", "errorCode", count(*)::int AS count
        FROM "bankEvents"
        WHERE "createdAt" >= $1 AND "errorCode" IS NOT NULL
        GROUP BY "event", "errorCode"
        ORDER BY count DESC, "event" ASC, "errorCode" ASC
    `, [since])

    const errors: BankFunnelError[] = errorResult.rows.map((row) => ({
        event: String(row.event),
        errorCode: String(row.errorCode),
        count: toNumber(row.count)
    }))

    return {
        since: since.toISOString(),
        sinceDays,
        steps,
        errors
    }
}
