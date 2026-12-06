import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import { accounts, transactions } from '~~/drizzle/schema'
import { getDashboard } from '#server/services/dashboard.service'
import { createUser, resetDb } from '../helpers/db'

const insertTransaction = async (
    userId: string,
    amount: string,
    typeTransaction: 'revenu' | 'depense',
    date: Date
) => {
    await db.insert(transactions).values({
        userId,
        typeTransaction,
        description: 'Dashboard test',
        devise: 'EUR',
        amount,
        recurrence: 'Aucune',
        startRecurrence: date,
        date
    })
}

describe('getDashboard', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('agrège les totaux et les mois courant/précédent en SQL', async () => {
        const user = await createUser()
        const now = new Date()
        const current = new Date(now.getFullYear(), now.getMonth(), 10)
        const previous = new Date(now.getFullYear(), now.getMonth() - 1, 10)

        await insertTransaction(user.id, '100', 'revenu', current)
        await insertTransaction(user.id, '40', 'depense', current)
        await insertTransaction(user.id, '50', 'revenu', previous)
        await insertTransaction(user.id, '10', 'depense', previous)

        const dashboard = await getDashboard(user.id)

        expect(dashboard.totals).toEqual({ income: 150, expense: 50, balance: 100 })
        expect(dashboard.currentPeriod).toEqual({ income: 100, expense: 40, balance: 60 })
        expect(dashboard.previousPeriod).toEqual({ income: 50, expense: 10, balance: 40 })
        expect(dashboard.period).toBe('month')
        expect(dashboard.recentTransactions).toHaveLength(4)
    })

    it('agrège le trimestre et l’année avec leur période précédente', async () => {
        const user = await createUser()
        const now = new Date()
        const year = now.getFullYear()
        const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3

        await insertTransaction(user.id, '300', 'revenu', new Date(year, quarterStartMonth, 10))
        await insertTransaction(user.id, '120', 'depense', new Date(year, quarterStartMonth + 1, 10))
        await insertTransaction(user.id, '80', 'revenu', new Date(year, quarterStartMonth + 2, 10))
        const previousQuarterDate = new Date(year, quarterStartMonth - 2, 10)
        await insertTransaction(user.id, '40', 'depense', previousQuarterDate)
        await insertTransaction(user.id, '500', 'revenu', new Date(year - 1, 5, 10))

        const quarter = await getDashboard(user.id, undefined, 'quarter')
        expect(quarter.period).toBe('quarter')
        expect(quarter.currentPeriod).toEqual({ income: 380, expense: 120, balance: 260 })
        expect(quarter.previousPeriod).toEqual({ income: 0, expense: 40, balance: -40 })

        const yearExpense = previousQuarterDate.getFullYear() === year ? 160 : 120
        const yearDashboard = await getDashboard(user.id, undefined, 'year')
        expect(yearDashboard.period).toBe('year')
        expect(yearDashboard.currentPeriod).toEqual({ income: 380, expense: yearExpense, balance: 380 - yearExpense })
        expect(yearDashboard.previousPeriod).toEqual({ income: 500, expense: 0, balance: 500 })
    })

    it('expose le solde initial et les mouvements de chaque compte', async () => {
        const user = await createUser()
        const now = new Date()

        const [account] = await db.insert(accounts).values({
            userId: user.id,
            accountName: 'Bourso',
            accountType: 'Epargne',
            balance: '800',
            currency: 'EUR'
        }).returning()

        await db.insert(transactions).values({
            userId: user.id,
            accountId: account!.id,
            typeTransaction: 'depense',
            description: 'Loyer',
            devise: 'EUR',
            amount: '800',
            recurrence: 'Aucune',
            startRecurrence: now,
            date: now
        })

        const dashboard = await getDashboard(user.id)

        expect(dashboard.accounts[0]).toMatchObject({
            name: 'Bourso',
            openingBalance: 800,
            currentBalance: 0,
            movements: -800
        })
    })
})
