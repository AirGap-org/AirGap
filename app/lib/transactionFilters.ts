export type TransactionTypeFilter = 'all' | 'revenu' | 'depense' | 'transfert'
export type TransactionPeriod = 'all' | 'month' | 'quarter' | 'year' | 'custom'

export type TransactionFilters = {
    type: TransactionTypeFilter
    period: TransactionPeriod
    from: string
    to: string
    categoryIds: string[]
    minAmount: number | null
    maxAmount: number | null
}

export type FilterableTransaction = {
    amount: number | string
    date: string | Date
    typeTransaction?: string | null
    description?: string | null
    category?: string | null
    categoryId?: string | null
    accountName?: string | null
}

export type SavedTransactionView = {
    id: string
    name: string
    filters: Partial<TransactionFilters>
    builtin?: boolean
}

export const UNCATEGORIZED_FILTER = 'none'

export const createDefaultFilters = (): TransactionFilters => ({
    type: 'all',
    period: 'all',
    from: '',
    to: '',
    categoryIds: [],
    minAmount: null,
    maxAmount: null,
})

export const BUILTIN_TRANSACTION_VIEWS: SavedTransactionView[] = [
    {
        id: 'builtin-month',
        name: 'Ce mois',
        builtin: true,
        filters: { period: 'month' },
    },
    {
        id: 'builtin-uncategorized',
        name: 'Non catégorisées',
        builtin: true,
        filters: { categoryIds: [UNCATEGORIZED_FILTER] },
    },
    {
        id: 'builtin-expenses-100',
        name: 'Dépenses > 100 €',
        builtin: true,
        filters: { type: 'depense', minAmount: 100 },
    },
]

const asQueryString = (value: unknown): string => {
    if (typeof value === 'string') return value
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
    return ''
}

const parseAmount = (value: unknown): number | null => {
    const raw = asQueryString(value)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

const parsePeriod = (value: unknown): TransactionPeriod => {
    const raw = asQueryString(value)
    return raw === 'month' || raw === 'quarter' || raw === 'year' || raw === 'custom'
        ? raw
        : 'all'
}

const parseType = (value: unknown): TransactionTypeFilter => {
    const raw = asQueryString(value)
    return raw === 'revenu' || raw === 'depense' || raw === 'transfert' ? raw : 'all'
}

const parseDateOnly = (value: string): Date | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    if (!match) return null
    const year = Number(match[1])
    const month = Number(match[2]) - 1
    const day = Number(match[3])
    const date = new Date(year, month, day)
    return Number.isNaN(date.getTime()) ? null : date
}

export const parseFiltersFromQuery = (query: Record<string, unknown>): TransactionFilters => {
    const category = asQueryString(query.category)
    const from = asQueryString(query.from)
    const to = asQueryString(query.to)

    return {
        type: parseType(query.type),
        period: parsePeriod(query.period),
        from: parseDateOnly(from) ? from : '',
        to: parseDateOnly(to) ? to : '',
        categoryIds: category
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
        minAmount: parseAmount(query.min),
        maxAmount: parseAmount(query.max),
    }
}

export const filtersToQuery = (filters: TransactionFilters): Record<string, string> => {
    const query: Record<string, string> = {}

    if (filters.type !== 'all') query.type = filters.type
    if (filters.period !== 'all') query.period = filters.period
    if (filters.period === 'custom') {
        if (filters.from) query.from = filters.from
        if (filters.to) query.to = filters.to
    }
    if (filters.categoryIds.length) query.category = filters.categoryIds.join(',')
    if (filters.minAmount !== null) query.min = String(filters.minAmount)
    if (filters.maxAmount !== null) query.max = String(filters.maxAmount)

    return query
}

export type PeriodBounds = {
    start: number | null
    end: number | null
}

export const resolvePeriodBounds = (
    period: TransactionPeriod,
    from: string,
    to: string,
    now: Date = new Date()
): PeriodBounds => {
    const year = now.getFullYear()
    const month = now.getMonth()

    if (period === 'month') {
        return {
            start: new Date(year, month, 1).getTime(),
            end: new Date(year, month + 1, 1).getTime(),
        }
    }

    if (period === 'quarter') {
        const startMonth = Math.floor(month / 3) * 3
        return {
            start: new Date(year, startMonth, 1).getTime(),
            end: new Date(year, startMonth + 3, 1).getTime(),
        }
    }

    if (period === 'year') {
        return {
            start: new Date(year, 0, 1).getTime(),
            end: new Date(year + 1, 0, 1).getTime(),
        }
    }

    if (period === 'custom') {
        const startDate = parseDateOnly(from)
        const endDate = parseDateOnly(to)
        return {
            start: startDate ? startDate.getTime() : null,
            end: endDate ? endDate.getTime() + 24 * 60 * 60 * 1000 : null,
        }
    }

    return { start: null, end: null }
}

export const filterTransactions = <T extends FilterableTransaction>(
    transactions: T[],
    filters: TransactionFilters,
    search: string,
    now: Date = new Date()
): T[] => {
    const { start, end } = resolvePeriodBounds(filters.period, filters.from, filters.to, now)
    const query = search.trim().toLowerCase()
    const categoryIds = new Set(filters.categoryIds)
    const wantsUncategorized = categoryIds.has(UNCATEGORIZED_FILTER)

    return transactions.filter((transaction) => {
        if (filters.type !== 'all' && transaction.typeTransaction !== filters.type) return false

        const timestamp = new Date(transaction.date).getTime()
        if (start !== null && timestamp < start) return false
        if (end !== null && timestamp >= end) return false

        if (categoryIds.size > 0) {
            const categoryId = transaction.categoryId ? String(transaction.categoryId) : ''
            const matchesCategory = categoryId !== '' && categoryIds.has(categoryId)
            if (!matchesCategory && !(wantsUncategorized && categoryId === '')) return false
        }

        const amount = Math.abs(Number(transaction.amount) || 0)
        if (filters.minAmount !== null && amount < filters.minAmount) return false
        if (filters.maxAmount !== null && amount > filters.maxAmount) return false

        if (!query) return true

        return [transaction.description, transaction.category, transaction.accountName]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(query))
    })
}

export const countActiveFilters = (filters: TransactionFilters): number => {
    let count = 0
    if (filters.type !== 'all') count += 1
    if (filters.period !== 'all') count += 1
    count += filters.categoryIds.length
    if (filters.minAmount !== null) count += 1
    if (filters.maxAmount !== null) count += 1
    return count
}

export const applyViewFilters = (view: SavedTransactionView): TransactionFilters => ({
    ...createDefaultFilters(),
    ...view.filters,
    categoryIds: [...(view.filters.categoryIds ?? [])],
})
