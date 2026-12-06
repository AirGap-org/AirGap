import { and, desc, eq, gte, lt, sql } from 'drizzle-orm'
import { db } from '#server/db'
import { assoTransactionsCategories, categories, transactions } from '~~/drizzle/schema'
import { getAccountsWithBalances } from '#server/services/accounts.service'

type PeriodRange = {
    start: Date
    end: Date
}

export type DashboardPeriod = 'month' | 'quarter' | 'year'

const resolvePeriodRanges = (period: DashboardPeriod, now: Date): { current: PeriodRange; previous: PeriodRange } => {
    const year = now.getFullYear()
    const monthIndex = now.getMonth()

    if (period === 'year') {
        return {
            current: { start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1) },
            previous: { start: new Date(year - 1, 0, 1), end: new Date(year, 0, 1) },
        }
    }

    if (period === 'quarter') {
        const startMonth = Math.floor(monthIndex / 3) * 3
        return {
            current: { start: new Date(year, startMonth, 1), end: new Date(year, startMonth + 3, 1) },
            previous: { start: new Date(year, startMonth - 3, 1), end: new Date(year, startMonth, 1) },
        }
    }

    return {
        current: monthRange(year, monthIndex),
        previous: monthRange(year, monthIndex - 1),
    }
}

const aggregatePeriod = async (userId: string, range?: PeriodRange, accountId?: string) => {
    const conditions = [eq(transactions.userId, userId)]

    if (accountId) {
        conditions.push(eq(transactions.accountId, accountId))
    }

    if (range) {
        conditions.push(gte(transactions.date, range.start), lt(transactions.date, range.end))
    }

    const [row] = await db.select({
        income: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.typeTransaction} = 'revenu' THEN ${transactions.amount}::numeric ELSE 0 END), 0)`,
        expense: sql<string>`COALESCE(SUM(CASE
            WHEN ${transactions.typeTransaction} = 'revenu' THEN 0
            WHEN ${transactions.typeTransaction} = 'transfert' THEN 0
            ELSE ${transactions.amount}::numeric
        END), 0)`
    })
        .from(transactions)
        .where(and(...conditions))

    const income = Number(row?.income ?? 0)
    const expense = Number(row?.expense ?? 0)

    return { income, expense, balance: income - expense }
}

const monthRange = (year: number, monthIndex: number): PeriodRange => ({
    start: new Date(year, monthIndex, 1),
    end: new Date(year, monthIndex + 1, 1)
})

export const getDashboard = async (userId: string, accountId?: string, period: DashboardPeriod = 'month') => {
    const now = new Date()
    const { current, previous } = resolvePeriodRanges(period, now)

    const recentConditions = [eq(transactions.userId, userId)]
    if (accountId) {
        recentConditions.push(eq(transactions.accountId, accountId))
    }

    const [totals, currentPeriod, previousPeriod, recentRows, accountRows] = await Promise.all([
        aggregatePeriod(userId, undefined, accountId),
        aggregatePeriod(userId, current, accountId),
        aggregatePeriod(userId, previous, accountId),
        db.select({
            id: transactions.id,
            amount: transactions.amount,
            description: transactions.description,
            date: transactions.date,
            typeTransaction: transactions.typeTransaction,
            transferDirection: transactions.transferDirection,
            categoryName: categories.name
        })
            .from(transactions)
            .leftJoin(assoTransactionsCategories, eq(transactions.id, assoTransactionsCategories.transactionId))
            .leftJoin(categories, eq(categories.id, assoTransactionsCategories.categoryId))
            .where(and(...recentConditions))
            .orderBy(desc(transactions.date))
            .limit(5),
        getAccountsWithBalances(userId)
    ])

    const netWorth = accountId
        ? (accountRows.find((account) => account.id === accountId)?.currentBalance ?? 0)
        : accountRows.reduce((sum, account) => sum + account.currentBalance, 0)

    return {
        totals,
        netWorth,
        selectedAccountId: accountId ?? null,
        period,
        periodRange: {
            start: current.start,
            end: current.end,
        },
        accounts: accountRows.map((account) => ({
            id: account.id,
            name: account.accountName,
            type: account.accountType,
            typeLabel: account.accountTypeLabel,
            currentBalance: account.currentBalance,
            openingBalance: account.openingBalance,
            movements: account.currentBalance - account.openingBalance,
            currency: account.currency,
            isArchived: account.isArchived
        })),
        currentPeriod,
        previousPeriod,
        recentTransactions: recentRows.map((row) => ({
            id: row.id,
            amount: Number(row.amount),
            description: decryptText(row.description || ''),
            date: row.date,
            typeTransaction: row.typeTransaction,
            transferDirection: row.transferDirection,
            categoryName: row.categoryName
        }))
    }
}
