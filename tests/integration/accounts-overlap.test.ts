import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import { transactions } from '~~/drizzle/schema'
import { getAccountTransactionOverlap } from '#server/services/accounts.service'
import { createAccount, createUser, resetDb } from '../helpers/db'

const insertTransaction = async (
    userId: string,
    accountId: string,
    date: string
): Promise<void> => {
    await db.insert(transactions).values({
        userId,
        accountId,
        typeTransaction: 'depense',
        description: 'Mouvement',
        devise: 'EUR',
        amount: '10',
        recurrence: 'Aucune',
        startRecurrence: new Date(date),
        date: new Date(date)
    })
}

describe('chevauchement des transactions par compte', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('compte les transactions récentes par compte', async () => {
        const user = await createUser()
        const first = await createAccount(user.id)
        const second = await createAccount(user.id)

        await insertTransaction(user.id, first.id, '2025-11-01T00:00:00.000Z')
        await insertTransaction(user.id, first.id, '2026-12-05T00:00:00.000Z')
        await insertTransaction(user.id, second.id, '2026-12-06T00:00:00.000Z')

        const overlap = await getAccountTransactionOverlap(
            user.id,
            new Date('2026-12-01T00:00:00.000Z')
        )

        expect(overlap).toHaveLength(2)
        expect(overlap.find((row) => row.accountId === first.id)).toMatchObject({
            transactionCount: 1,
            lastTransactionDate: '2026-12-05'
        })
        expect(overlap.find((row) => row.accountId === second.id)).toMatchObject({
            transactionCount: 1
        })
    })

    it('ignore les autres utilisateurs et les transactions sans compte', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)
        const other = await createUser()
        const otherAccount = await createAccount(other.id)

        await insertTransaction(user.id, account.id, '2026-12-05T00:00:00.000Z')
        await insertTransaction(other.id, otherAccount.id, '2026-12-05T00:00:00.000Z')

        await db.insert(transactions).values({
            userId: user.id,
            accountId: null,
            typeTransaction: 'depense',
            description: 'Sans compte',
            devise: 'EUR',
            amount: '5',
            recurrence: 'Aucune',
            startRecurrence: new Date('2026-12-05T00:00:00.000Z'),
            date: new Date('2026-12-05T00:00:00.000Z')
        })

        const overlap = await getAccountTransactionOverlap(
            user.id,
            new Date('2026-12-01T00:00:00.000Z')
        )

        expect(overlap).toEqual([{
            accountId: account.id,
            transactionCount: 1,
            lastTransactionDate: '2026-12-05'
        }])
    })
})
