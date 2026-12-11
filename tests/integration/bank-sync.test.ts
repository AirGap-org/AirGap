import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '#server/db'
import {
    bankAccounts,
    bankConnections,
    bankSessions,
    bankSyncRuns,
    transactions
} from '~~/drizzle/schema'
import { completeBankAuthorization } from '#server/services/bank/consent.service'
import { getAccountWithBalance } from '#server/services/accounts.service'
import {
    rollbackBankSyncRun,
    syncBankAccounts,
    type BankSyncDeps
} from '#server/services/bank/sync.service'
import {
    createAccount,
    createUser,
    resetDb
} from '../helpers/db'
import {
    createBankAccount,
    createBankAuthRequest,
    createBankConnection,
    createBankSession
} from '../helpers/bank'
import {
    createEnableBankingFetchMock,
    loadEnableBankingFixture,
    type EnableBankingFetchMock
} from '../helpers/enableBanking'

const NOW = new Date('2026-12-08T12:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000

type FixtureTransaction = Record<string, unknown> & {
    entry_reference?: string | null
    transaction_id?: string | null
    status?: string
}

type TransactionsPayload = {
    transactions: FixtureTransaction[]
    continuation_key?: string | null
}

const loadTransactions = (): FixtureTransaction[] =>
    loadEnableBankingFixture<TransactionsPayload>('transactions.json').transactions

const balancesFixture = () => loadEnableBankingFixture('balances.json')
const emptyTransactions = () => loadEnableBankingFixture<TransactionsPayload>('transactions-empty.json')

const copyTransaction = (
    source: FixtureTransaction,
    overrides: Partial<FixtureTransaction> = {}
): FixtureTransaction => ({
    ...source,
    entry_reference: `entry-${randomUUID()}`,
    transaction_id: `tx-${randomUUID()}`,
    ...overrides
})

type SyncContext = {
    userId: string
    connectionId: string
    sessionId: string
}

const createContext = async (options: {
    linked?: boolean
    currency?: string
    lastSyncedAt?: Date | null
    identificationHash?: string
    externalAccountUid?: string
    sessionExternalId?: string
    accessValidUntil?: Date
} = {}): Promise<SyncContext> => {
    const user = await createUser()
    const connection = await createBankConnection(user.id, { status: 'active' })
    const session = await createBankSession(user.id, connection.id, {
        externalSessionId: options.sessionExternalId ?? randomUUID(),
        accessValidUntil: options.accessValidUntil ?? new Date('2027-01-01T00:00:00.000Z'),
        lastSyncedAt: options.lastSyncedAt ?? null
    })
    const linkedAccount = options.linked === false ? null : await createAccount(user.id)

    await createBankAccount(user.id, connection.id, {
        bankSessionId: session.id,
        externalAccountUid: options.externalAccountUid ?? 'uid-account-a',
        identificationHash: options.identificationHash ?? `hash-${randomUUID()}`,
        name: 'Compte de test A',
        currency: options.currency ?? 'EUR',
        status: linkedAccount ? 'linked' : 'pending',
        linkedAccountId: linkedAccount?.id ?? null
    })

    return {
        userId: user.id,
        connectionId: connection.id,
        sessionId: session.id
    }
}

const createFetchMock = (
    uid: string,
    transactionsPayload: TransactionsPayload | (() => TransactionsPayload) = () => ({
        transactions: loadTransactions(),
        continuation_key: null
    }),
    options: { balances?: unknown, balancesStatus?: number } = {}
): EnableBankingFetchMock => createEnableBankingFetchMock({
    [`/accounts/${uid}/balances`]: {
        body: options.balances ?? balancesFixture(),
        status: options.balancesStatus
    },
    [`/accounts/${uid}/transactions`]: () => {
        const payload = typeof transactionsPayload === 'function'
            ? transactionsPayload()
            : transactionsPayload

        return { body: payload }
    }
})

const deps = (fetchImpl: EnableBankingFetchMock, now = NOW): BankSyncDeps => ({
    fetchImpl,
    now,
    retry: { maxAttempts: 1, sleep: async () => undefined }
})

/**
 * Mock d'une banque qui limite la période de transactions : refuse les
 * historiques plus longs que `maxDays` avec le code bancaire fourni, et
 * accepte le reste.
 */
const createPeriodLimitedFetchMock = (
    options: { maxDays?: number, upstreamCode?: string } = {}
): EnableBankingFetchMock => {
    const maxDays = options.maxDays ?? 30
    const upstreamCode = options.upstreamCode ?? 'WRONG_TRANSACTIONS_PERIOD'
    const limitDate = new Date(NOW.getTime() - maxDays * DAY_MS).toISOString().slice(0, 10)

    return createEnableBankingFetchMock({
        '/accounts/uid-account-a/balances': { body: balancesFixture() },
        '/accounts/uid-account-a/transactions': (url) => {
            const dateFrom = new URL(url).searchParams.get('date_from')

            if (!dateFrom || dateFrom < limitDate) {
                return {
                    status: 400,
                    body: { code: 400, message: 'Transactions period refused', error: upstreamCode }
                }
            }

            return {
                body: { transactions: loadTransactions(), continuation_key: null }
            }
        }
    })
}

const countTransactions = async (userId: string, accountId?: string): Promise<number> => {
    const rows = await db.select({ id: transactions.id })
        .from(transactions)
        .where(accountId
            ? and(eq(transactions.userId, userId), eq(transactions.accountId, accountId))
            : eq(transactions.userId, userId))

    return rows.length
}

describe('syncBankAccounts', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('importe les comptes, soldes et transactions puis re-synchronise sans doublon', async () => {
        const context = await createContext({ linked: false })
        const fetchImpl = createFetchMock('uid-account-a')

        const first = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        expect(first.status).toBe('success')
        expect(first.accountsSynced).toBe(1)
        expect(first.transactionsImported).toBe(32)

        const [bankAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, context.userId))

        expect(bankAccount?.status).toBe('linked')
        expect(bankAccount?.linkedAccountId).toBeTruthy()
        expect(bankAccount?.lastBalance).toBe('-952.280')
        expect(bankAccount?.syncFromDate).toBeInstanceOf(Date)

        const imported = await db.select()
            .from(transactions)
            .where(eq(transactions.userId, context.userId))

        expect(imported).toHaveLength(32)
        expect(imported.every((row) => row.source === 'enablebanking')).toBe(true)
        expect(imported.every((row) => Boolean(row.externalId))).toBe(true)
        expect(imported.some((row) => row.externalId?.endsWith('00000000-0000-4000-8000-000000000001')))
            .toBe(true)
        expect(imported.filter((row) => row.typeTransaction === 'revenu')).toHaveLength(9)
        expect(imported.filter((row) => row.typeTransaction === 'depense')).toHaveLength(23)

        const account = await getAccountWithBalance(
            context.userId,
            bankAccount!.linkedAccountId as string
        )
        expect(account?.currentBalance).toBeCloseTo(-952.28, 3)

        const second = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        expect(second.status).toBe('success')
        expect(second.transactionsImported).toBe(0)
        expect(await countTransactions(context.userId)).toBe(32)
    })

    it('importe les nouvelles transactions et ignore les pending', async () => {
        const context = await createContext()
        const base = loadTransactions()
        let payload: TransactionsPayload = {
            transactions: [
                ...base,
                { ...copyTransaction(base[0]!), status: 'PDNG' }
            ],
            continuation_key: null
        }
        const fetchImpl = createFetchMock('uid-account-a', () => payload)

        const first = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        expect(first.transactionsImported).toBe(32)

        payload = {
            transactions: [...payload.transactions, copyTransaction(base[0]!)],
            continuation_key: null
        }

        const second = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        expect(second.transactionsImported).toBe(1)
        expect(await countTransactions(context.userId)).toBe(33)

        // Le filtre BOOK est appliqué côté AirGap : le paramètre n'est plus
        // envoyé aux banques qui le refusent (Crédit Mutuel).
        const transactionCalls = fetchImpl.calls.filter((call) => call.url.includes('/transactions'))
        expect(transactionCalls.every((call) => !new URL(call.url).searchParams.has('transaction_status')))
            .toBe(true)
    })

    it('retombe sur 30 jours quand la banque refuse la période demandée', async () => {
        const context = await createContext()
        const fetchImpl = createPeriodLimitedFetchMock({ maxDays: 30 })

        const result = await syncBankAccounts(context.userId, { historyDays: 90 }, deps(fetchImpl))

        expect(result.status).toBe('success')
        expect(result.transactionsImported).toBe(32)
        expect(result.accounts[0]?.warnings).toContain('BANK_SYNC_HISTORY_REDUCED')

        const transactionCalls = fetchImpl.calls.filter((call) => call.url.includes('/transactions'))
        expect(transactionCalls).toHaveLength(2)
        expect(new URL(transactionCalls[0]!.url).searchParams.get('date_from')).toBe('2026-09-09')
        expect(new URL(transactionCalls[1]!.url).searchParams.get('date_from')).toBe('2026-11-08')

        const [bankAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, context.userId))

        expect(bankAccount?.syncFromDate?.toISOString()).toBe('2026-11-08T12:00:00.000Z')
    })

    it('applique le repli aussi sur ASPSP_ERROR (Crédit Mutuel)', async () => {
        const context = await createContext()
        const fetchImpl = createPeriodLimitedFetchMock({ maxDays: 30, upstreamCode: 'ASPSP_ERROR' })

        const result = await syncBankAccounts(context.userId, { historyDays: 180 }, deps(fetchImpl))

        expect(result.status).toBe('success')
        expect(result.transactionsImported).toBe(32)
        expect(result.accounts[0]?.warnings).toContain('BANK_SYNC_HISTORY_REDUCED')
        expect(fetchImpl.calls.filter((call) => call.url.includes('/transactions'))).toHaveLength(2)
    })

    it('applique le repli aussi sur WRONG_REQUEST_PARAMETERS (Crédit Mutuel)', async () => {
        const context = await createContext()
        const fetchImpl = createPeriodLimitedFetchMock({
            maxDays: 30,
            upstreamCode: 'WRONG_REQUEST_PARAMETERS'
        })

        const result = await syncBankAccounts(context.userId, { historyDays: 90 }, deps(fetchImpl))

        expect(result.status).toBe('success')
        expect(result.transactionsImported).toBe(32)
        expect(result.accounts[0]?.warnings).toContain('BANK_SYNC_HISTORY_REDUCED')

        const transactionCalls = fetchImpl.calls.filter((call) => call.url.includes('/transactions'))
        expect(transactionCalls).toHaveLength(2)
        expect(new URL(transactionCalls[0]!.url).searchParams.get('date_from')).toBe('2026-09-09')
        expect(new URL(transactionCalls[1]!.url).searchParams.get('date_from')).toBe('2026-11-08')
    })

    it('ne retente pas quand l’historique demandé tient en 30 jours', async () => {
        const context = await createContext()
        const fetchImpl = createPeriodLimitedFetchMock({ maxDays: 0 })

        const result = await syncBankAccounts(context.userId, { historyDays: 30 }, deps(fetchImpl))

        expect(result.status).toBe('failed')
        expect(result.accounts[0]?.errorCode).toBe('EB_BANK_ERROR')
        expect(fetchImpl.calls.filter((call) => call.url.includes('/transactions'))).toHaveLength(1)
    })

    it('ne retente pas sur une autre erreur bancaire', async () => {
        const context = await createContext()
        const fetchImpl = createPeriodLimitedFetchMock({ maxDays: 0, upstreamCode: 'ASPSP_TIMEOUT' })

        const result = await syncBankAccounts(context.userId, { historyDays: 90 }, deps(fetchImpl))

        expect(result.status).toBe('failed')
        expect(fetchImpl.calls.filter((call) => call.url.includes('/transactions'))).toHaveLength(1)
    })

    it('suit la pagination avec continuation_key seul', async () => {
        const context = await createContext()
        const base = loadTransactions()
        const pages: Record<string, TransactionsPayload> = {
            '': { transactions: base.slice(0, 10), continuation_key: 'page-2' },
            'page-2': { transactions: base.slice(10, 20), continuation_key: null }
        }
        const fetchImpl = createEnableBankingFetchMock({
            '/accounts/uid-account-a/balances': { body: balancesFixture() },
            '/accounts/uid-account-a/transactions': (url) => {
                const params = new URL(url).searchParams
                const key = params.get('continuation_key') ?? ''

                // Un ASPSP strict refuse les dates avec un continuation_key.
                if (key && (params.has('date_from') || params.has('date_to'))) {
                    return {
                        status: 422,
                        body: { code: 422, message: 'Wrong request parameters', error: 'WRONG_REQUEST_PARAMETERS' }
                    }
                }

                return { body: pages[key] }
            }
        })

        const result = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        expect(result.status).toBe('success')
        expect(result.transactionsImported).toBe(20)

        const transactionCalls = fetchImpl.calls.filter((call) => call.url.includes('/transactions'))
        expect(transactionCalls).toHaveLength(2)
        expect(new URL(transactionCalls[1]!.url).searchParams.get('continuation_key')).toBe('page-2')
        expect(new URL(transactionCalls[1]!.url).searchParams.has('date_from')).toBe(false)
        expect(new URL(transactionCalls[1]!.url).searchParams.has('date_to')).toBe(false)
    })

    it('poursuit les autres comptes quand un compte échoue en 429', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date('2027-01-01T00:00:00.000Z')
        })
        const linked = await createAccount(user.id)
        const other = await createAccount(user.id)

        await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            externalAccountUid: 'uid-rate-limited',
            identificationHash: 'hash-rate-limited',
            name: 'Compte rate limited',
            currency: 'EUR',
            status: 'linked',
            linkedAccountId: linked.id
        })
        await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            externalAccountUid: 'uid-ok',
            identificationHash: 'hash-ok',
            name: 'Compte OK',
            currency: 'EUR',
            status: 'linked',
            linkedAccountId: other.id
        })

        const fetchImpl = createEnableBankingFetchMock({
            '/accounts/uid-rate-limited/balances': { body: balancesFixture() },
            '/accounts/uid-rate-limited/transactions': {
                status: 429,
                body: loadEnableBankingFixture('error-429.json')
            },
            '/accounts/uid-ok/balances': { body: balancesFixture() },
            '/accounts/uid-ok/transactions': {
                body: { transactions: loadTransactions(), continuation_key: null }
            }
        })

        const result = await syncBankAccounts(user.id, {}, deps(fetchImpl))

        expect(result.status).toBe('partial')
        expect(result.accountsSynced).toBe(1)
        expect(result.transactionsImported).toBe(32)
        expect(result.accounts.find((account) => account.status === 'failed')?.errorCode)
            .toBe('EB_RATE_LIMITED')
        expect(result.accounts.find((account) => account.status === 'success')?.transactionsImported)
            .toBe(32)
        expect(await countTransactions(user.id, other.id)).toBe(32)
        expect(await countTransactions(user.id, linked.id)).toBe(0)

        const [run] = await db.select().from(bankSyncRuns)
            .where(eq(bankSyncRuns.id, result.runId as string))
        expect(run?.status).toBe('partial')
        expect(run?.errorCode).toBe('EB_RATE_LIMITED')
        expect(run?.trigger).toBe('manual')
    })

    it('gère un compte sans transaction', async () => {
        const context = await createContext()
        const fetchImpl = createFetchMock('uid-account-a', emptyTransactions())

        const result = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        expect(result.status).toBe('success')
        expect(result.transactionsImported).toBe(0)
        expect(result.accounts[0]?.transactionsSeen).toBe(0)
        expect(await countTransactions(context.userId)).toBe(0)
    })

    it('importe 2000 transactions dans le délai de test', async () => {
        const context = await createContext()
        const base = loadTransactions()
        const bulk = Array.from({ length: 2000 }, (_, index) => copyTransaction(base[index % base.length]!, {
            entry_reference: `bulk-${index}`,
            transaction_id: `bulk-tx-${index}`
        }))
        const fetchImpl = createFetchMock('uid-account-a', {
            transactions: bulk,
            continuation_key: null
        })

        const startedAt = Date.now()
        const result = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        const duration = Date.now() - startedAt

        expect(result.status).toBe('success')
        expect(result.transactionsImported).toBe(2000)
        expect(duration).toBeLessThan(60_000)
        expect(await countTransactions(context.userId)).toBe(2000)
    })

    it('démarre au lendemain de la dernière transaction avec sinceLastTransaction', async () => {
        const context = await createContext()
        const [bankAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, context.userId))
        const accountId = bankAccount!.linkedAccountId as string

        await db.insert(transactions).values({
            userId: context.userId,
            accountId,
            typeTransaction: 'depense',
            description: 'Dernier achat importé en CSV',
            devise: 'EUR',
            amount: '12.50',
            recurrence: 'Aucune',
            startRecurrence: new Date('2026-12-01T00:00:00.000Z'),
            date: new Date('2026-12-01T00:00:00.000Z'),
            source: 'manual'
        })

        const fetchImpl = createFetchMock('uid-account-a')
        const result = await syncBankAccounts(
            context.userId,
            { sinceLastTransaction: true },
            deps(fetchImpl)
        )

        expect(result.status).toBe('success')

        const transactionsCall = fetchImpl.calls.find((call) =>
            new URL(call.url).pathname === '/accounts/uid-account-a/transactions'
        )
        expect(transactionsCall).toBeTruthy()
        expect(new URL(transactionsCall!.url).searchParams.get('date_from')).toBe('2026-12-02')

        const [updated] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, context.userId))
        expect(updated?.syncFromDate?.toISOString().slice(0, 10)).toBe('2026-12-02')
    })

    it('conserve un syncFromDate existant malgré sinceLastTransaction', async () => {
        const context = await createContext()
        const [bankAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, context.userId))

        await db.update(bankAccounts)
            .set({ syncFromDate: new Date('2026-11-15T00:00:00.000Z') })
            .where(eq(bankAccounts.id, bankAccount!.id))

        const fetchImpl = createFetchMock('uid-account-a')
        await syncBankAccounts(context.userId, { sinceLastTransaction: true }, deps(fetchImpl))

        const transactionsCall = fetchImpl.calls.find((call) =>
            new URL(call.url).pathname === '/accounts/uid-account-a/transactions'
        )
        expect(new URL(transactionsCall!.url).searchParams.get('date_from')).toBe('2026-11-15')
    })

    it('déduplique par importSignature quand aucun identifiant externe n’existe', async () => {
        const context = await createContext()
        const base = copyTransaction(loadTransactions()[0]!, {
            entry_reference: null,
            transaction_id: null
        })
        const duplicate = { ...base }
        const payload: TransactionsPayload = {
            transactions: [base, duplicate],
            continuation_key: null
        }
        const fetchImpl = createFetchMock('uid-account-a', payload)

        const first = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        expect(first.transactionsImported).toBe(2)

        const rows = await db.select().from(transactions)
            .where(eq(transactions.userId, context.userId))
        expect(rows.every((row) => row.externalId === null)).toBe(true)
        expect(rows.every((row) => Boolean(row.importSignature))).toBe(true)
        expect(new Set(rows.map((row) => row.importSignature)).size).toBe(2)

        const second = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        expect(second.transactionsImported).toBe(0)
        expect(await countTransactions(context.userId)).toBe(2)
    })

    it('préserve le rattachement et ne duplique pas après reconnexion', async () => {
        const sessionFixture = loadEnableBankingFixture<{
            session_id: string
            access: { valid_until: string }
            accounts: Array<{ identification_hash: string }>
        }>('session.json')
        const context = await createContext({
            sessionExternalId: sessionFixture.session_id,
            accessValidUntil: new Date(sessionFixture.access.valid_until),
            identificationHash: sessionFixture.accounts[0]!.identification_hash
        })
        const [before] = await db.select().from(bankAccounts)
            .where(and(
                eq(bankAccounts.userId, context.userId),
                eq(bankAccounts.identificationHash, sessionFixture.accounts[0]!.identification_hash)
            ))

        const fetchImpl = createEnableBankingFetchMock({
            '/sessions': { body: loadEnableBankingFixture('session.json') },
            '/accounts/uid-account-a/balances': { body: balancesFixture() },
            '/accounts/uid-account-a/transactions': {
                body: { transactions: loadTransactions(), continuation_key: null }
            },
            '/accounts/22222222-2222-4222-8222-222222222222/balances': { body: balancesFixture() },
            '/accounts/22222222-2222-4222-8222-222222222222/transactions': {
                body: emptyTransactions()
            },
            '/accounts/33333333-3333-4333-8333-333333333333/balances': { body: balancesFixture() },
            '/accounts/33333333-3333-4333-8333-333333333333/transactions': {
                body: emptyTransactions()
            }
        })

        const first = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        expect(first.transactionsImported).toBe(32)

        const [connection] = await db.select().from(bankConnections)
            .where(eq(bankConnections.id, context.connectionId))
        const { state } = await createBankAuthRequest(context.userId, connection!.id)

        await completeBankAuthorization(context.userId, { state, code: 'code-test' }, {
            fetchImpl,
            now: NOW
        })

        const [afterReconnect] = await db.select().from(bankAccounts)
            .where(and(
                eq(bankAccounts.userId, context.userId),
                eq(bankAccounts.identificationHash, sessionFixture.accounts[0]!.identification_hash)
            ))

        expect(afterReconnect?.id).toBe(before?.id)
        expect(afterReconnect?.linkedAccountId).toBe(before?.linkedAccountId)

        const second = await syncBankAccounts(context.userId, {}, deps(fetchImpl))
        expect(second.transactionsImported).toBe(0)
        expect(await countTransactions(context.userId)).toBe(32)
    })

    it('signale les comptes hors EUR sans les importer', async () => {
        const context = await createContext({ currency: 'USD' })
        const fetchImpl = createFetchMock('uid-account-a')

        const result = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        expect(result.status).toBe('success')
        expect(result.accounts[0]).toMatchObject({
            status: 'skipped',
            errorCode: 'BANK_SYNC_UNSUPPORTED_CURRENCY'
        })
        expect(await countTransactions(context.userId)).toBe(0)
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('applique le quota de 4 synchronisations manuelles par jour', async () => {
        const context = await createContext()
        const fetchImpl = createFetchMock('uid-account-a')

        await db.insert(bankSyncRuns).values(Array.from({ length: 4 }, () => ({
            userId: context.userId,
            connectionId: context.connectionId,
            bankSessionId: context.sessionId,
            trigger: 'manual' as const,
            startedAt: NOW,
            finishedAt: NOW,
            status: 'success' as const
        })))

        await expect(syncBankAccounts(context.userId, {}, deps(fetchImpl)))
            .rejects.toMatchObject({ code: 'BANK_SYNC_RATE_LIMITED' })
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('limite la synchronisation automatique à une toutes les 6 h', async () => {
        const context = await createContext({
            lastSyncedAt: new Date(NOW.getTime() - 60 * 60_000)
        })
        const fetchImpl = createFetchMock('uid-account-a')

        const skipped = await syncBankAccounts(context.userId, { mode: 'auto' }, deps(fetchImpl))

        expect(skipped.status).toBe('skipped')
        expect(skipped.reason).toBe('interval')
        expect(skipped.nextSyncAt?.getTime()).toBe(
            NOW.getTime() - 60 * 60_000 + 6 * 60 * 60_000
        )
        expect(fetchImpl.calls).toHaveLength(0)

        const [session] = await db.select().from(bankSessions)
            .where(eq(bankSessions.id, context.sessionId))
        await db.update(bankSessions)
            .set({ lastSyncedAt: new Date(NOW.getTime() - 7 * 60 * 60_000) })
            .where(eq(bankSessions.id, session!.id))

        const synced = await syncBankAccounts(context.userId, { mode: 'auto' }, deps(fetchImpl))
        expect(synced.transactionsImported).toBe(32)

        const [run] = await db.select().from(bankSyncRuns)
            .where(eq(bankSyncRuns.id, synced.runId as string))
        expect(run?.trigger).toBe('auto')
    })

    it('refuse deux synchronisations simultanées et ignore le verrou en mode auto', async () => {
        const context = await createContext()
        const fetchImpl = createFetchMock('uid-account-a')

        await db.insert(bankSyncRuns).values({
            userId: context.userId,
            connectionId: context.connectionId,
            bankSessionId: context.sessionId,
            trigger: 'manual',
            startedAt: new Date(NOW.getTime() - 60_000),
            status: 'running'
        })

        await expect(syncBankAccounts(context.userId, {}, deps(fetchImpl)))
            .rejects.toMatchObject({ code: 'BANK_SYNC_IN_PROGRESS' })

        const skipped = await syncBankAccounts(context.userId, { mode: 'auto' }, deps(fetchImpl))
        expect(skipped.status).toBe('skipped')
        expect(skipped.reason).toBe('in_progress')
        expect(fetchImpl.calls).toHaveLength(0)
    })

    it('respecte un compte ignoré et permet de le réactiver', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date('2027-01-01T00:00:00.000Z')
        })
        const linked = await createAccount(user.id)
        const bankAccount = await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            externalAccountUid: 'uid-account-a',
            identificationHash: 'hash-ignored',
            name: 'Compte ignoré',
            currency: 'EUR',
            status: 'ignored',
            linkedAccountId: linked.id
        })
        const fetchImpl = createFetchMock('uid-account-a')

        const skipped = await syncBankAccounts(user.id, {}, deps(fetchImpl))
        expect(skipped.accounts[0]?.status).toBe('skipped')
        expect(fetchImpl.calls).toHaveLength(0)

        const restored = await syncBankAccounts(user.id, {
            mapping: [{ bankAccountId: bankAccount.id, ignore: false }]
        }, deps(fetchImpl))

        expect(restored.accounts[0]?.status).toBe('success')
        expect(restored.transactionsImported).toBe(32)
    })

    it('annule un lot et conserve les transactions des autres imports', async () => {
        const context = await createContext({ linked: false })
        const fetchImpl = createFetchMock('uid-account-a')
        const first = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        expect(first.runId).toBeTruthy()
        expect(await countTransactions(context.userId)).toBe(32)

        const [bankAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, context.userId))
        const linkedAccountId = bankAccount!.linkedAccountId as string

        // Écriture manuelle : elle ne doit jamais être supprimée par le rollback.
        await db.insert(transactions).values({
            userId: context.userId,
            accountId: linkedAccountId,
            typeTransaction: 'depense',
            description: 'Saisie manuelle',
            devise: 'EUR',
            amount: '10',
            recurrence: 'Aucune',
            startRecurrence: NOW,
            date: NOW,
            source: 'manual'
        })

        const rollback = await rollbackBankSyncRun(context.userId, first.runId!, new Date('2026-12-09T12:00:00.000Z'))

        expect(rollback.status).toBe('cancelled')
        expect(rollback.deletedTransactions).toBe(32)
        expect(rollback.affectedAccountIds).toEqual([linkedAccountId])

        const remaining = await db.select().from(transactions)
            .where(eq(transactions.userId, context.userId))
        expect(remaining).toHaveLength(1)
        expect(remaining[0]?.description).toBe('Saisie manuelle')

        const [run] = await db.select().from(bankSyncRuns)
            .where(eq(bankSyncRuns.id, first.runId!))
        expect(run?.status).toBe('cancelled')

        const [updatedBankAccount] = await db.select().from(bankAccounts)
            .where(eq(bankAccounts.id, bankAccount!.id))
        expect(updatedBankAccount?.syncFromDate).toBeNull()

        const account = await getAccountWithBalance(context.userId, linkedAccountId)
        // Le solde initial est recalé pour conserver le dernier solde bancaire connu.
        expect(account?.currentBalance).toBeCloseTo(-952.28, 3)
    })

    it('est idempotent et refuse le run d’un autre utilisateur', async () => {
        const context = await createContext({ linked: false })
        const fetchImpl = createFetchMock('uid-account-a')
        const first = await syncBankAccounts(context.userId, {}, deps(fetchImpl))

        const second = await rollbackBankSyncRun(context.userId, first.runId!)
        expect(second.status).toBe('cancelled')

        const again = await rollbackBankSyncRun(context.userId, first.runId!)
        expect(again.status).toBe('already_cancelled')
        expect(again.deletedTransactions).toBe(0)

        const other = await createUser()
        await expect(rollbackBankSyncRun(other.id, first.runId!))
            .rejects.toMatchObject({ code: 'BANK_SYNC_RUN_NOT_FOUND' })
    })

    it('refuse d’annuler un run en cours', async () => {
        const context = await createContext()
        const [run] = await db.insert(bankSyncRuns).values({
            userId: context.userId,
            connectionId: context.connectionId,
            bankSessionId: context.sessionId,
            trigger: 'manual',
            startedAt: NOW,
            status: 'running'
        }).returning()

        await expect(rollbackBankSyncRun(context.userId, run!.id))
            .rejects.toMatchObject({ code: 'BANK_SYNC_IN_PROGRESS' })
    })

    it('rattache explicitement un compte AirGap existant', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id, { status: 'active' })
        const session = await createBankSession(user.id, connection.id, {
            accessValidUntil: new Date('2027-01-01T00:00:00.000Z')
        })
        const target = await createAccount(user.id)
        const bankAccount = await createBankAccount(user.id, connection.id, {
            bankSessionId: session.id,
            externalAccountUid: 'uid-account-a',
            identificationHash: 'hash-explicit',
            name: 'Compte bancaire',
            currency: 'EUR',
            status: 'pending'
        })
        const fetchImpl = createFetchMock('uid-account-a')

        const result = await syncBankAccounts(user.id, {
            mapping: [{ bankAccountId: bankAccount.id, airgapAccountId: target.id }]
        }, deps(fetchImpl))

        expect(result.accounts[0]?.airgapAccountId).toBe(target.id)
        const [updated] = await db.select().from(bankAccounts)
            .where(eq(bankAccounts.id, bankAccount.id))
        expect(updated?.linkedAccountId).toBe(target.id)
        expect(updated?.status).toBe('linked')
    })
})
