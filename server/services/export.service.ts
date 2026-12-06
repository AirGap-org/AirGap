import { eq, inArray, isNull, or } from 'drizzle-orm'
import { db } from '#server/db'
import {
    accounts,
    assoAccountsCategories,
    assoBudgetCategories,
    assoTransactionsCategories,
    budgets,
    categories,
    recurrences,
    senderRecipient,
    transactions,
    users,
} from '~~/drizzle/schema'
import { decryptText } from '#server/utils/crypto'

type CategoryLink = { categoryId: string }

const groupCategoryIds = <T extends CategoryLink>(
    rows: T[],
    key: (row: T) => string,
): Map<string, string[]> => {
    const result = new Map<string, string[]>()

    for (const row of rows) {
        const id = key(row)
        const list = result.get(id) ?? []
        list.push(row.categoryId)
        result.set(id, list)
    }

    return result
}

/**
 * Construit un export complet des données de l'utilisateur.
 * Aucun secret (mot de passe, secret 2FA, hash de jeton) n'est inclus.
 * Les descriptions de transactions sont déchiffrées pour l'utilisateur.
 */
export const buildUserExport = async (userId: string) => {
    const [profile] = await db.select({
        id: users.id,
        email: users.email,
        name: users.name,
        authProvider: users.authProvider,
        twoFactorEnabled: users.twoFactorEnabled,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
    }).from(users).where(eq(users.id, userId))

    if (!profile) {
        throw createError({ statusCode: 404, message: 'Utilisateur introuvable' })
    }

    const [userAccounts, userBudgets, userTransactions, userCategories] = await Promise.all([
        db.select().from(accounts).where(eq(accounts.userId, userId)),
        db.select().from(budgets).where(eq(budgets.userId, userId)),
        db.select().from(transactions).where(eq(transactions.userId, userId)),
        db.select().from(categories).where(or(eq(categories.userId, userId), isNull(categories.userId))),
    ])

    const accountIds = userAccounts.map(account => account.id)
    const transactionIds = userTransactions.map(transaction => transaction.id)
    const budgetIds = userBudgets.map(budget => budget.id)
    const parentIds = [...transactionIds, ...budgetIds]
    const recipientIds = [...new Set(
        userTransactions
            .map(transaction => transaction.senderRecipientId)
            .filter((id): id is string => Boolean(id))
    )]

    const recipientConditions = [
        accountIds.length ? inArray(senderRecipient.accountId, accountIds) : null,
        recipientIds.length ? inArray(senderRecipient.id, recipientIds) : null,
    ].filter((condition): condition is NonNullable<typeof condition> => Boolean(condition))

    const [
        transactionCategories,
        budgetCategories,
        accountCategories,
        recipients,
        userRecurrences,
    ] = await Promise.all([
        transactionIds.length
            ? db.select().from(assoTransactionsCategories).where(inArray(assoTransactionsCategories.transactionId, transactionIds))
            : Promise.resolve([]),
        budgetIds.length
            ? db.select().from(assoBudgetCategories).where(inArray(assoBudgetCategories.budgetId, budgetIds))
            : Promise.resolve([]),
        accountIds.length
            ? db.select().from(assoAccountsCategories).where(inArray(assoAccountsCategories.accountId, accountIds))
            : Promise.resolve([]),
        recipientConditions.length
            ? db.select().from(senderRecipient).where(or(...recipientConditions))
            : Promise.resolve([]),
        parentIds.length
            ? db.select().from(recurrences).where(inArray(recurrences.parentId, parentIds))
            : Promise.resolve([]),
    ])

    const categoriesByTransaction = groupCategoryIds(
        transactionCategories,
        row => row.transactionId,
    )
    const categoriesByBudget = groupCategoryIds(budgetCategories, row => row.budgetId)
    const categoriesByAccount = groupCategoryIds(accountCategories, row => row.accountId)

    return {
        version: 1,
        exportedAt: new Date().toISOString(),
        user: profile,
        accounts: userAccounts.map(account => ({
            ...account,
            categoryIds: categoriesByAccount.get(account.id) ?? [],
        })),
        categories: userCategories,
        budgets: userBudgets.map(budget => ({
            ...budget,
            categoryIds: categoriesByBudget.get(budget.id) ?? [],
        })),
        transactions: userTransactions.map(transaction => ({
            ...transaction,
            description: decryptText(transaction.description || ''),
            categoryIds: categoriesByTransaction.get(transaction.id) ?? [],
        })),
        senderRecipients: recipients,
        recurrences: userRecurrences,
    }
}
