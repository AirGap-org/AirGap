import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import { transactions } from '~~/drizzle/schema'
import {
    countUserTransactions,
    getUserTransactions
} from '#server/services/transactions.service'
import { encryptText } from '#server/utils/crypto'
import { createAccount, createUser, resetDb } from '../helpers/db'

const insertTransaction = async (
    userId: string,
    accountId: string,
    overrides: Partial<typeof transactions.$inferInsert> = {}
) => {
    const [row] = await db.insert(transactions).values({
        userId,
        accountId,
        typeTransaction: 'depense',
        description: encryptText('Achat de test'),
        devise: 'EUR',
        amount: '10',
        recurrence: 'Aucune',
        startRecurrence: new Date('2026-12-01T00:00:00.000Z'),
        date: new Date('2026-12-01T00:00:00.000Z'),
        ...overrides
    }).returning()

    return row!
}

describe('origine des transactions', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('renvoie la source et filtre sans mélanger les origines', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)

        await insertTransaction(user.id, account.id, { description: encryptText('Saisie manuelle') })
        await insertTransaction(user.id, account.id, { description: encryptText('Import CSV') })
        await insertTransaction(user.id, account.id, {
            description: encryptText('Écriture bancaire'),
            source: 'enablebanking',
            externalId: randomUUID()
        })

        const all = await getUserTransactions(user.id, account.id)
        expect(all).toHaveLength(3)
        expect(all.every((row) => row.source === 'manual' || row.source === 'enablebanking')).toBe(true)

        const bankOnly = await getUserTransactions(user.id, account.id, {}, 'enablebanking')
        expect(bankOnly).toHaveLength(1)
        expect(bankOnly[0]?.source).toBe('enablebanking')

        const manualOnly = await getUserTransactions(user.id, account.id, {}, 'manual')
        expect(manualOnly).toHaveLength(2)
        expect(manualOnly.every((row) => row.source === 'manual')).toBe(true)

        expect(await countUserTransactions(user.id, account.id, 'enablebanking')).toBe(1)
        expect(await countUserTransactions(user.id, account.id, 'manual')).toBe(2)
        expect(await countUserTransactions(user.id, account.id)).toBe(3)
    })

    it('ne renvoie jamais les transactions d’un autre utilisateur', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)
        const other = await createUser()
        const otherAccount = await createAccount(other.id)

        await insertTransaction(user.id, account.id, { source: 'enablebanking', externalId: randomUUID() })
        await insertTransaction(other.id, otherAccount.id, { source: 'enablebanking', externalId: randomUUID() })

        expect(await getUserTransactions(user.id, undefined, {}, 'enablebanking')).toHaveLength(1)
        expect(await countUserTransactions(user.id, undefined, 'enablebanking')).toBe(1)
    })
})
