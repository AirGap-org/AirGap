import { beforeEach, describe, expect, it } from 'vitest'
import { eq, isNull } from 'drizzle-orm'
import { db } from '#server/db'
import {
    accounts,
    assoAccountsCategories,
    assoBudgetCategories,
    assoTransactionsCategories,
    bankConnections,
    budgets,
    categories,
    recurrences,
    senderRecipient,
    transactions,
    users
} from '~~/drizzle/schema'
import { deleteUserData } from '#server/services/user.service'
import {
    createAccount,
    createBudget,
    createCategory,
    createTransaction,
    createUser,
    resetDb,
} from '../helpers/db'
import { createBankConnection } from '../helpers/bank'

describe('suppression des données utilisateur', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('supprime toutes les données de l’utilisateur et de ses dépendances', async () => {
        const user = await createUser({ name: 'Alice Suppression' })
        const account = await createAccount(user.id)
        const category = await createCategory(user.id, 'Catégorie suppression')
        const transaction = await createTransaction(user.id, category.id, 'Transaction à supprimer')
        const budget = await createBudget(user.id, category.id, 'Budget à supprimer', account.id)
        const connection = await createBankConnection(user.id)

        await db.insert(assoAccountsCategories).values({
            accountId: account.id,
            categoryId: category.id,
        })

        const [recipient] = await db.insert(senderRecipient).values({
            accountId: account.id,
            name: 'Marchand à supprimer',
        }).returning()

        await db.update(transactions)
            .set({ senderRecipientId: recipient!.id })
            .where(eq(transactions.id, transaction.id))

        await db.insert(recurrences).values({
            parentType: 'transaction',
            parentId: transaction.id,
            frequency: 'monthly',
            startDate: new Date('2026-01-01T00:00:00Z'),
        })

        await deleteUserData(user.id)

        expect(await db.select().from(users).where(eq(users.id, user.id))).toHaveLength(0)
        expect(await db.select().from(accounts).where(eq(accounts.userId, user.id))).toHaveLength(0)
        expect(await db.select().from(transactions).where(eq(transactions.userId, user.id))).toHaveLength(0)
        expect(await db.select().from(budgets).where(eq(budgets.userId, user.id))).toHaveLength(0)
        expect(await db.select().from(categories).where(eq(categories.userId, user.id))).toHaveLength(0)
        expect(await db.select().from(bankConnections).where(eq(bankConnections.userId, user.id))).toHaveLength(0)

        expect(await db.select().from(assoTransactionsCategories)
            .where(eq(assoTransactionsCategories.transactionId, transaction.id))).toHaveLength(0)
        expect(await db.select().from(assoBudgetCategories)
            .where(eq(assoBudgetCategories.budgetId, budget.id))).toHaveLength(0)
        expect(await db.select().from(assoAccountsCategories)
            .where(eq(assoAccountsCategories.accountId, account.id))).toHaveLength(0)
        expect(await db.select().from(senderRecipient)
            .where(eq(senderRecipient.id, recipient!.id))).toHaveLength(0)
        expect(await db.select().from(recurrences)
            .where(eq(recurrences.parentId, transaction.id))).toHaveLength(0)

        // La connexion bancaire est bien partie (cascade users -> bankConnections).
        expect(connection.id).toBeTruthy()
    })

    it('préserve les données d’un autre utilisateur et les catégories système', async () => {
        const alice = await createUser({ email: 'alice-delete@example.com' })
        const bob = await createUser({ email: 'bob-delete@example.com' })

        const aliceAccount = await createAccount(alice.id)
        const aliceCategory = await createCategory(alice.id)
        await createTransaction(alice.id, aliceCategory.id, 'Transaction Alice')

        const bobAccount = await createAccount(bob.id)
        const bobCategory = await createCategory(bob.id)
        const bobTransaction = await createTransaction(bob.id, bobCategory.id, 'Transaction Bob')

        await deleteUserData(alice.id)

        expect(await db.select().from(users).where(eq(users.id, alice.id))).toHaveLength(0)
        expect(await db.select().from(users).where(eq(users.id, bob.id))).toHaveLength(1)
        expect(await db.select().from(accounts).where(eq(accounts.id, aliceAccount.id))).toHaveLength(0)
        expect(await db.select().from(accounts).where(eq(accounts.id, bobAccount.id))).toHaveLength(1)
        expect(await db.select().from(transactions).where(eq(transactions.id, bobTransaction.id))).toHaveLength(1)
        expect(await db.select().from(categories).where(eq(categories.id, bobCategory.id))).toHaveLength(1)

        const systemCategories = await db.select().from(categories).where(isNull(categories.userId))
        expect(systemCategories.length).toBeGreaterThan(0)
    })

    it('supprime un utilisateur sans aucune donnée métier', async () => {
        const user = await createUser({ email: 'vide-delete@example.com' })

        await deleteUserData(user.id)

        expect(await db.select().from(users).where(eq(users.id, user.id))).toHaveLength(0)
    })
})
