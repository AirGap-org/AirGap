export type DashboardPeriod = 'month' | 'quarter' | 'year'

export type DashboardTransaction = {
    amount: number | string
    date: string | Date
    typeStr?: string
    typeTransactionsId?: number
}

export type IncomeExpensePoint = {
    dateLabel: string
    income: number
    expense: number
}

export type BalancePoint = {
    dateLabel: string
    balance: number
}

const isIncome = (transaction: DashboardTransaction): boolean =>
    transaction.typeStr === 'income' || transaction.typeTransactionsId === 1

const monthKey = (date: Date): string => date.toLocaleString('fr-FR', { month: 'short' })

const dayKey = (date: Date): string => date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit'
})

/**
 * Agrège les revenus et dépenses sur la période sélectionnée. Les périodes
 * sans mouvement sont retirées, comme dans les graphiques historiques.
 */
export const buildIncomeExpenseSeries = (
    transactions: DashboardTransaction[],
    period: DashboardPeriod,
    year: number,
    month: number,
    quarter: number
): IncomeExpensePoint[] => {
    const grouped = new Map<string, { income: number; expense: number }>()

    if (period === 'year') {
        for (let index = 0; index < 12; index++) {
            grouped.set(monthKey(new Date(year, index, 1)), { income: 0, expense: 0 })
        }
    } else if (period === 'quarter') {
        const start = (quarter - 1) * 3
        for (let index = 0; index < 3; index++) {
            grouped.set(monthKey(new Date(year, start + index, 1)), { income: 0, expense: 0 })
        }
    } else {
        const days = new Date(year, month, 0).getDate()
        for (let day = 1; day <= days; day++) {
            grouped.set(dayKey(new Date(year, month - 1, day)), { income: 0, expense: 0 })
        }
    }

    for (const transaction of transactions) {
        const date = new Date(transaction.date)
        const key = period === 'month' ? dayKey(date) : monthKey(date)
        const entry = grouped.get(key)
        if (!entry) continue

        const amount = Math.abs(Number(transaction.amount))
        if (isIncome(transaction)) {
            entry.income += amount
        } else {
            entry.expense += amount
        }
    }

    return Array.from(grouped, ([dateLabel, values]) => ({ dateLabel, ...values }))
        .filter((point) => point.income > 0 || point.expense > 0)
}

/**
 * Construit l'évolution du solde sur la période sélectionnée. Le mois est
 * découpé par jour, le trimestre et l'année par mois.
 */
export const buildPeriodBalanceSeries = (
    transactions: DashboardTransaction[],
    initialBalance: number,
    period: DashboardPeriod,
    year: number,
    month: number,
    quarter: number
): BalancePoint[] => {
    const start = period === 'month'
        ? new Date(year, month - 1, 1)
        : period === 'quarter'
            ? new Date(year, (quarter - 1) * 3, 1)
            : new Date(year, 0, 1)
    const end = period === 'month'
        ? new Date(year, month, 1)
        : period === 'quarter'
            ? new Date(year, (quarter - 1) * 3 + 3, 1)
            : new Date(year + 1, 0, 1)

    const sorted = transactions
        .filter((transaction) => {
            const date = new Date(transaction.date)
            return date >= start && date < end
        })
        .sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime())

    if (sorted.length === 0 && initialBalance === 0) return []

    const startLabel = 'Début'
    const points = new Map<string, number>()

    if (period === 'month') {
        let running = initialBalance
        for (const transaction of sorted) {
            const date = new Date(transaction.date)
            const amount = Math.abs(Number(transaction.amount))
            const signed = transaction.typeStr === 'expense' || (!transaction.typeStr && Number(transaction.amount) < 0)
                ? -amount
                : amount
            running += signed
            points.set(dayKey(date), running)
        }
    } else {
        let running = initialBalance
        for (const transaction of sorted) {
            const amount = Math.abs(Number(transaction.amount))
            const signed = transaction.typeStr === 'expense' || (!transaction.typeStr && Number(transaction.amount) < 0)
                ? -amount
                : amount
            running += signed
            points.set(monthKey(new Date(transaction.date)), running)
        }
    }

    const series: BalancePoint[] = [
        { dateLabel: startLabel, balance: initialBalance },
        ...Array.from(points, ([dateLabel, balance]) => ({ dateLabel, balance })),
    ]

    return series.filter((point, index) => index === 0 || point.dateLabel !== series[index - 1]?.dateLabel)
}

/**
 * Construit l'évolution du solde à partir du solde d'ouverture de la période
 * (solde initial + mouvements antérieurs) et des transactions de l'année.
 */
export const buildBalanceSeries = (
    transactions: DashboardTransaction[],
    initialBalance: number,
    year: number
): BalancePoint[] => {
    if (transactions.length === 0 && initialBalance === 0) return []

    let running = initialBalance
    const points = new Map<string, number>()
    points.set(dayKey(new Date(year, 0, 1)), initialBalance)

    const sorted = [...transactions].sort(
        (left, right) => new Date(left.date).getTime() - new Date(right.date).getTime()
    )

    for (const transaction of sorted) {
        const date = new Date(transaction.date)
        const amount = Math.abs(Number(transaction.amount))

        if (transaction.typeStr === 'expense' || (!transaction.typeStr && Number(transaction.amount) < 0)) {
            running -= amount
        } else {
            running += amount
        }

        if (date.getFullYear() === year) {
            points.set(dayKey(date), running)
        }
    }

    return Array.from(points, ([dateLabel, balance]) => ({ dateLabel, balance }))
}
