import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import {
    bankConnections,
    bankSyncRuns,
    type BankConnectionStatus
} from '~~/drizzle/schema'
import {
    syncAllBankConnections,
    type BankSyncDeps
} from '#server/services/bank/sync.service'
import { createAccount, createUser, resetDb } from '../helpers/db'
import { createBankAccount, createBankConnection, createBankSession } from '../helpers/bank'
import {
    createEnableBankingFetchMock,
    loadEnableBankingFixture,
    type EnableBankingFetchMock
} from '../helpers/enableBanking'

const NOW = new Date('2026-12-08T12:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000

const loadTransactions = (): unknown[] =>
    loadEnableBankingFixture<{ transactions: unknown[] }>('transactions.json').transactions

const createFetchMock = (): EnableBankingFetchMock => createEnableBankingFetchMock({
    '/accounts/uid-account-a/balances': { body: loadEnableBankingFixture('balances.json') },
    '/accounts/uid-account-a/transactions': {
        body: { transactions: loadTransactions(), continuation_key: null }
    }
})

const deps = (fetchImpl: EnableBankingFetchMock): BankSyncDeps => ({
    fetchImpl,
    now: NOW,
    retry: { maxAttempts: 1, sleep: async () => undefined }
})

type AutoSyncContext = {
    userId: string
    connectionId: string
    sessionId: string
}

const createAutoSyncContext = async (options: {
    status?: BankConnectionStatus
    lastSyncedAt?: Date | null
    accessValidUntil?: Date
    externalAccountUid?: string
} = {}): Promise<AutoSyncContext> => {
    const user = await createUser()
    const connection = await createBankConnection(user.id, { status: options.status ?? 'active' })
    const session = await createBankSession(user.id, connection.id, {
        accessValidUntil: options.accessValidUntil ?? new Date('2027-01-01T00:00:00.000Z'),
        lastSyncedAt: options.lastSyncedAt ?? null
    })
    const linkedAccount = await createAccount(user.id)

    await createBankAccount(user.id, connection.id, {
        bankSessionId: session.id,
        externalAccountUid: options.externalAccountUid ?? 'uid-account-a',
        identificationHash: `hash-${randomUUID()}`,
        name: 'Compte automatique',
        currency: 'EUR',
        status: 'linked',
        linkedAccountId: linkedAccount.id
    })

    return {
        userId: user.id,
        connectionId: connection.id,
        sessionId: session.id
    }
}

describe('synchronisation bancaire automatique (planificateur)', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('synchronise toutes les connexions actives', async () => {
        await createAutoSyncContext()
        await createAutoSyncContext()
        const fetchImpl = createFetchMock()

        const summary = await syncAllBankConnections({ deps: deps(fetchImpl) })

        expect(summary).toEqual({ connections: 2, synced: 2, skipped: 0, failed: 0 })

        const runs = await db.select().from(bankSyncRuns)
        expect(runs).toHaveLength(2)
        expect(runs.every((run) => run.trigger === 'auto' && run.status === 'success')).toBe(true)
    })

    it('ignore les connexions qui ne sont pas actives', async () => {
        await createAutoSyncContext({ status: 'pending' })
        await createAutoSyncContext({ status: 'error' })
        const fetchImpl = createFetchMock()

        const summary = await syncAllBankConnections({ deps: deps(fetchImpl) })

        expect(summary).toEqual({ connections: 0, synced: 0, skipped: 0, failed: 0 })
        expect(fetchImpl.calls).toHaveLength(0)
        expect(await db.select().from(bankSyncRuns)).toHaveLength(0)
    })

    it('respecte l’intervalle minimal de 6 h entre deux synchros', async () => {
        await createAutoSyncContext({
            lastSyncedAt: new Date(NOW.getTime() - 60 * 60_000)
        })
        const fetchImpl = createFetchMock()

        const summary = await syncAllBankConnections({ deps: deps(fetchImpl) })

        expect(summary).toEqual({ connections: 1, synced: 0, skipped: 1, failed: 0 })
        expect(fetchImpl.calls).toHaveLength(0)
        expect(await db.select().from(bankSyncRuns)).toHaveLength(0)
    })

    it('marque une connexion dont le consentement a expiré', async () => {
        const context = await createAutoSyncContext({
            accessValidUntil: new Date(NOW.getTime() - DAY_MS)
        })
        const fetchImpl = createFetchMock()

        const summary = await syncAllBankConnections({ deps: deps(fetchImpl) })

        expect(summary).toEqual({ connections: 1, synced: 0, skipped: 0, failed: 1 })
        expect(fetchImpl.calls).toHaveLength(0)

        const [connection] = await db.select()
            .from(bankConnections)
            .where(eq(bankConnections.id, context.connectionId))
        expect(connection?.status).toBe('expired')

        // La connexion expirée sort du lot suivant.
        const next = await syncAllBankConnections({ deps: deps(fetchImpl) })
        expect(next.connections).toBe(0)
    })

    it('isole l’échec d’une connexion', async () => {
        await createAutoSyncContext()
        await createAutoSyncContext({ externalAccountUid: 'uid-compte-inconnu' })
        const fetchImpl = createFetchMock()

        const summary = await syncAllBankConnections({ deps: deps(fetchImpl) })

        expect(summary).toEqual({ connections: 2, synced: 1, skipped: 0, failed: 1 })

        const runs = await db.select().from(bankSyncRuns)
        expect(runs).toHaveLength(2)
        expect(runs.map((run) => run.status).sort()).toEqual(['failed', 'success'])
    })
})
