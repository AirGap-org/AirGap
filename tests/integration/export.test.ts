import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { transactions } from '~~/drizzle/schema'
import { buildUserExport } from '#server/services/export.service'
import { encryptText } from '#server/utils/crypto'
import {
    createAccount,
    createCategory,
    createTransaction,
    createUser,
    resetDb,
} from '../helpers/db'
import { createBankAccount, createBankConnection } from '../helpers/bank'

describe('export des données', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('exporte les données de l’utilisateur, sans secret, avec descriptions déchiffrées', async () => {
        const user = await createUser({ name: 'Alice Export' })
        const account = await createAccount(user.id)
        const category = await createCategory(user.id, 'Salaire export')
        const transaction = await createTransaction(user.id, category.id)

        await db.update(transactions)
            .set({ description: encryptText('Salaire de décembre'), accountId: account.id })
            .where(eq(transactions.id, transaction.id))

        const payload = await buildUserExport(user.id)

        expect(payload.user).toMatchObject({ id: user.id, email: user.email, name: 'Alice Export' })
        expect(payload.user).not.toHaveProperty('password')
        expect(payload.user).not.toHaveProperty('twoFactorSecret')
        expect(payload.accounts).toHaveLength(1)
        expect(payload.transactions).toHaveLength(1)
        expect(payload.transactions[0]?.description).toBe('Salaire de décembre')
        expect(payload.transactions[0]?.categoryIds).toEqual([category.id])
        expect(payload.categories.some(entry => entry.id === category.id)).toBe(true)
    })

    it('n’exporte jamais les données d’un autre utilisateur', async () => {
        const alice = await createUser({ email: 'alice-export@example.com' })
        const bob = await createUser({ email: 'bob-export@example.com' })
        const aliceCategory = await createCategory(alice.id)
        const bobCategory = await createCategory(bob.id)

        await createTransaction(alice.id, aliceCategory.id, 'Transaction Alice')
        await createTransaction(bob.id, bobCategory.id, 'Transaction Bob')

        const payload = await buildUserExport(alice.id)

        expect(payload.transactions).toHaveLength(1)
        expect(payload.transactions[0]?.description).toContain('Alice')
        expect(payload.transactions.some(entry => entry.description.includes('Bob'))).toBe(false)
    })

    it('n’exporte jamais les secrets de connexion bancaire', async () => {
        const user = await createUser({ email: 'bank-export@example.com' })
        const connection = await createBankConnection(user.id)
        await createBankAccount(user.id, connection.id)

        const payload = await buildUserExport(user.id)
        const serialized = JSON.stringify(payload)

        expect(serialized).not.toContain(connection.encryptedPrivateKey)
        expect(serialized).not.toContain(connection.keyFingerprint)
        expect(serialized).not.toContain('encryptedPrivateKey')
        expect(serialized).not.toContain('keyFingerprint')
        expect(serialized).not.toContain('PRIVATE KEY')
    })
})
