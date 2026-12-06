import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { categories, transactions } from '~~/drizzle/schema'
import { importTransactionsBulk } from '#server/services/transactions.service'
import { encryptText } from '#server/utils/crypto'
import { legacyTransactionSignature } from '#server/utils/signature'
import { createAccount, createUser, resetDb } from '../helpers/db'

describe('importTransactionsBulk', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('crée les catégories inconnues pour l’utilisateur courant, jamais en global', async () => {
        const user = await createUser()
        const categoryName = `Catégorie import ${Date.now()}`

        const transaction = {
            date: new Date('2026-02-01T00:00:00Z'),
            description: 'Achat importé',
            amount: 42,
            typeTransaction: 'depense' as const,
            categoryName
        }

        const count = await importTransactionsBulk(user.id, [transaction])

        expect(count).toBe(1)

        // Un second import identique doit être ignoré grâce à la signature.
        expect(await importTransactionsBulk(user.id, [transaction])).toBe(0)

        const created = await db.query.categories.findFirst({
            where: eq(categories.name, categoryName)
        })

        expect(created).toBeTruthy()
        expect(created?.userId).toBe(user.id)
    })

    it('conserve le compte fourni quand il appartient à l’utilisateur', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)

        await importTransactionsBulk(user.id, [{
            date: new Date('2026-03-01T00:00:00Z'),
            description: 'Transaction avec compte',
            amount: 12,
            typeTransaction: 'depense',
            accountId: account.id
        }])

        const imported = await db.query.transactions.findFirst({
            where: eq(transactions.description, 'Transaction avec compte')
        })

        // La description est chiffrée : on retrouve donc la ligne par montant.
        const rows = await db.select().from(transactions).where(eq(transactions.accountId, account.id))

        expect(imported).toBeUndefined()
        expect(rows).toHaveLength(1)
    })

    it('conserve deux transactions identiques dans le même import', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)
        const transaction = {
            date: new Date('2026-05-01T00:00:00Z'),
            description: 'Café identique',
            amount: 3.5,
            typeTransaction: 'depense' as const,
            accountId: account.id
        }

        expect(await importTransactionsBulk(user.id, [transaction, { ...transaction }])).toBe(2)
        expect(await importTransactionsBulk(user.id, [transaction, { ...transaction }])).toBe(0)

        const rows = await db.select().from(transactions).where(eq(transactions.accountId, account.id))
        expect(rows).toHaveLength(2)
    })

    it('conserve la même opération sur deux comptes', async () => {
        const user = await createUser()
        const first = await createAccount(user.id)
        const second = await createAccount(user.id)
        const transaction = {
            date: new Date('2026-05-02T00:00:00Z'),
            description: 'Achat multi-comptes',
            amount: 12.34,
            typeTransaction: 'depense' as const
        }

        expect(await importTransactionsBulk(user.id, [
            { ...transaction, accountId: first.id },
            { ...transaction, accountId: second.id }
        ])).toBe(2)
    })

    it('distingue un revenu et une dépense de même montant', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)
        const date = new Date('2026-05-03T00:00:00Z')

        expect(await importTransactionsBulk(user.id, [
            { date, description: 'Même libellé', amount: 50, typeTransaction: 'revenu', accountId: account.id },
            { date, description: 'Même libellé', amount: -50, typeTransaction: 'depense', accountId: account.id }
        ])).toBe(2)
    })

    it('reconnaît les signatures v1 déjà en base', async () => {
        const user = await createUser()
        const account = await createAccount(user.id)
        const date = new Date('2026-05-04T00:00:00Z')
        const description = 'Ancien import v1'
        const amount = 42

        await db.insert(transactions).values({
            userId: user.id,
            accountId: account.id,
            typeTransaction: 'depense',
            description: encryptText(description),
            devise: 'EUR',
            amount: String(amount),
            recurrence: 'Aucune',
            startRecurrence: date,
            date,
            importSignature: legacyTransactionSignature(date, amount, description)
        })

        expect(await importTransactionsBulk(user.id, [{
            date,
            description,
            amount,
            typeTransaction: 'depense',
            accountId: account.id
        }])).toBe(0)
    })
})
