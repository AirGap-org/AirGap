type BudgetCategory = {
    id: string
}

export type BudgetSpentInput = {
    accountId: string
    startDate: string | Date
    endDate: string | Date
    categories?: BudgetCategory[]
}

export type TransactionSpentInput = {
    typeTransaction: string
    categoryId: string | null
    accountId: string | null
    date: string | Date
    amount: string | number
}

/**
 * Montant consommé par un budget : dépenses de ses catégories, rattachées à
 * son compte et comprises dans sa période. Une transaction déplacée vers un
 * autre compte sort donc naturellement du budget.
 */
export const computeBudgetSpent = (
    budget: BudgetSpentInput,
    transactions: TransactionSpentInput[]
): number => {
    if (!budget.categories || budget.categories.length === 0) return 0

    const categoryIds = new Set(budget.categories.map((category) => category.id))
    const start = new Date(budget.startDate)
    const end = new Date(budget.endDate)

    return transactions
        .filter((transaction) => {
            if (transaction.typeTransaction !== 'depense') return false
            if (!transaction.categoryId || !categoryIds.has(transaction.categoryId)) return false
            if (transaction.accountId !== budget.accountId) return false

            const date = new Date(transaction.date)
            return date >= start && date <= end
        })
        .reduce((total, transaction) => total + Number(transaction.amount), 0)
}
