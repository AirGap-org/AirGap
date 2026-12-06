import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { transactions } from '~~/drizzle/schema'
import { bulkUpdateTransactions } from '#server/services/transactions.service'
import {
    createAccount,
    createCategory,
    createTransaction,
    createUser,
    resetDb,
    transactionAssociations,
} from '../helpers/db'

const readTransaction = async (id: string) => db.query.transactions.findFirst({
    where: eq(transactions.id, id),
})

describe('bulkUpdateTransactions', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('assigne une catégorie à toutes les transactions du propriétaire', async () => {
        const user = await createUser()
        const source = await createCategory(user.id)
        const target = await createCategory(user.id)
        const first = await createTransaction(user.id, source.id)
        const second = await createTransaction(user.id, source.id)

        const count = await bulkUpdateTransactions(user.id, [first.id, second.id], {
            action: 'category',
            categoryId: target.id,
        })

        expect(count).toBe(2)
        expect((await transactionAssociations(first.id))[0]?.categoryId).toBe(target.id)
        expect((await transactionAssociations(second.id))[0]?.categoryId).toBe(target.id)
    })

    it('retire la catégorie quand categoryId vaut null', async () => {
        const user = await createUser()
        const category = await createCategory(user.id)
        const transaction = await createTransaction(user.id, category.id)

        await bulkUpdateTransactions(user.id, [transaction.id], { action: 'category', categoryId: null })

        expect(await transactionAssociations(transaction.id)).toHaveLength(0)
    })

    it('déplace les transactions vers un compte et change leur type', async () => {
        const user = await createUser()
        const category = await createCategory(user.id)
        const account = await createAccount(user.id)
        const first = await createTransaction(user.id, category.id)
        const second = await createTransaction(user.id, category.id)

        await bulkUpdateTransactions(user.id, [first.id, second.id], {
            action: 'account',
            accountId: account.id,
        })
        await bulkUpdateTransactions(user.id, [first.id, second.id], {
            action: 'type',
            typeTransaction: 'revenu',
        })

        const updatedFirst = await readTransaction(first.id)
        const updatedSecond = await readTransaction(second.id)
        expect(updatedFirst?.accountId).toBe(account.id)
        expect(updatedSecond?.accountId).toBe(account.id)
        expect(updatedFirst?.typeTransaction).toBe('revenu')
        expect(updatedSecond?.typeTransaction).toBe('revenu')
    })

    it('refuse la sélection dès qu’une transaction appartient à un autre utilisateur', async () => {
        const owner = await createUser()
        const attacker = await createUser()
        const ownerCategory = await createCategory(owner.id)
        const attackerCategory = await createCategory(attacker.id)
        const owned = await createTransaction(attacker.id, attackerCategory.id)
        const victim = await createTransaction(owner.id, ownerCategory.id)

        await expect(bulkUpdateTransactions(attacker.id, [owned.id, victim.id], {
            action: 'category',
            categoryId: attackerCategory.id,
        })).rejects.toMatchObject({ statusCode: 404 })

        expect((await transactionAssociations(victim.id))[0]?.categoryId).toBe(ownerCategory.id)
        expect((await transactionAssociations(owned.id))[0]?.categoryId).toBe(attackerCategory.id)
    })
})
