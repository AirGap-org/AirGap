import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { accounts, transactions } from '~~/drizzle/schema'
import {
    createTransfer,
    deleteTransaction,
    getUserTransactions,
    updateTransaction
} from '#server/services/transactions.service'
import { getAccountsWithBalances } from '#server/services/accounts.service'
import { getDashboard } from '#server/services/dashboard.service'
import { createAccount, createUser, resetDb } from '../helpers/db'

const setOpeningBalance = async (accountId: string, balance: string) => {
    await db.update(accounts).set({ balance }).where(eq(accounts.id, accountId))
}

describe('virements entre comptes', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('crée deux écritures liées et déplace le solde sans changer le patrimoine', async () => {
        const user = await createUser()
        const from = await createAccount(user.id)
        const to = await createAccount(user.id)
        await setOpeningBalance(from.id, '1000')

        const result = await createTransfer({
            userId: user.id,
            fromAccountId: from.id,
            toAccountId: to.id,
            amount: 250,
            date: new Date('2026-05-10T12:00:00Z'),
        })

        expect(result.transfer.outgoing?.transferDirection).toBe('out')
        expect(result.transfer.incoming?.transferDirection).toBe('in')
        expect(result.transfer.outgoing?.transferId).toBe(result.transfer.incoming?.transferId)

        const balances = await getAccountsWithBalances(user.id)
        const source = balances.find((account) => account.id === from.id)
        const destination = balances.find((account) => account.id === to.id)

        expect(source?.currentBalance).toBe(750)
        expect(destination?.currentBalance).toBe(250)

        const dashboard = await getDashboard(user.id)
        expect(dashboard.netWorth).toBe(1000)
    })

    it("n'est ni un revenu ni une dépense pour le dashboard", async () => {
        const user = await createUser()
        const from = await createAccount(user.id)
        const to = await createAccount(user.id)
        await setOpeningBalance(from.id, '1000')

        await createTransfer({
            userId: user.id,
            fromAccountId: from.id,
            toAccountId: to.id,
            amount: 400,
            date: new Date(),
        })

        const dashboard = await getDashboard(user.id)

        expect(dashboard.totals).toEqual({ income: 0, expense: 0, balance: 0 })
        expect(dashboard.currentPeriod).toEqual({ income: 0, expense: 0, balance: 0 })
    })

    it('expose le compte d’en face dans la liste des transactions', async () => {
        const user = await createUser()
        const from = await createAccount(user.id)
        const to = await createAccount(user.id)

        await createTransfer({
            userId: user.id,
            fromAccountId: from.id,
            toAccountId: to.id,
            amount: 90,
            date: new Date(),
            description: 'Épargne du mois',
        })

        const rows = await getUserTransactions(user.id)
        expect(rows).toHaveLength(2)

        const outgoing = rows.find((row) => row.transferDirection === 'out')
        const incoming = rows.find((row) => row.transferDirection === 'in')

        expect(outgoing?.transferAccountName).toBe(to.accountName)
        expect(incoming?.transferAccountName).toBe(from.accountName)
        expect(outgoing?.description).toBe('Épargne du mois')
    })

    it('supprime les deux écritures en une seule opération', async () => {
        const user = await createUser()
        const from = await createAccount(user.id)
        const to = await createAccount(user.id)

        const result = await createTransfer({
            userId: user.id,
            fromAccountId: from.id,
            toAccountId: to.id,
            amount: 120,
            date: new Date(),
        })

        const deleted = await deleteTransaction(result.transfer.outgoing!.id, user.id)
        expect(deleted?.id).toBe(result.transfer.outgoing!.id)

        const remaining = await db.select({ id: transactions.id })
            .from(transactions)
            .where(eq(transactions.userId, user.id))

        expect(remaining).toHaveLength(0)
    })

    it('refuse la modification et la suppression par un autre utilisateur', async () => {
        const owner = await createUser()
        const attacker = await createUser()
        const from = await createAccount(owner.id)
        const to = await createAccount(owner.id)

        const result = await createTransfer({
            userId: owner.id,
            fromAccountId: from.id,
            toAccountId: to.id,
            amount: 60,
            date: new Date(),
        })

        await expect(
            updateTransaction(result.transfer.outgoing!.id, owner.id, { description: 'modifié' })
        ).rejects.toThrow(/virement/i)

        expect(await deleteTransaction(result.transfer.outgoing!.id, attacker.id)).toBeUndefined()

        const remaining = await db.select({ id: transactions.id })
            .from(transactions)
            .where(eq(transactions.userId, owner.id))

        expect(remaining).toHaveLength(2)
    })
})
