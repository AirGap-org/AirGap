import { and, asc, desc, eq, gt, gte, inArray, isNotNull, lte, ne, sql } from 'drizzle-orm'
import { db } from '#server/db'
import {
    accounts,
    assoTransactionsCategories,
    bankAccounts,
    bankConnections,
    bankSessions,
    bankSyncRuns,
    transactions,
    type BankAccount,
    type BankSession,
    type BankSyncTrigger
} from '~~/drizzle/schema'
import {
    createEnableBankingClient,
    decryptEnableBankingPrivateKey,
    isEnableBankingError,
    type EnableBankingClient,
    type EnableBankingClientOptions,
    type EnableBankingFetch,
    type EnableBankingPsu,
    type EnableBankingRetryOptions
} from '#server/utils/enableBanking'
import { bankError, toBankErrorPayload, type BankErrorCode } from '#server/utils/bankErrors'
import { encryptText } from '#server/utils/crypto'
import { transactionSignature } from '#server/utils/signature'
import {
    buildBankExternalId,
    calculateOpeningBalance,
    mapBankTransaction,
    parseBankBalances,
    parseBankTransactionsPage,
    pickBookedBalance,
    roundBankAmount,
    type BankBalance,
    type MappedBankTransaction
} from '#server/utils/bankSync'
import {
    BANK_DEFAULT_HISTORY_DAYS,
    BANK_HISTORY_DAYS,
    BANK_SYNC_CURRENCY,
    BANK_SYNC_MAX_PER_DAY,
    BANK_SYNC_MIN_INTERVAL_HOURS,
    type BankHistoryDays
} from '~~/shared/bank'
import { getBankConnection } from './connection.service'

const DAY_MS = 24 * 60 * 60 * 1000
/** Période de repli quand la banque refuse un historique plus long. */
const FALLBACK_HISTORY_DAYS = 30
/**
 * Un run sans fin depuis 30 min est considéré comme interrompu. Le premier
 * import peut être long (pagination, repli d'historique) : un seuil trop bas
 * ferait repartir une synchronisation en parallèle.
 */
const ACTIVE_RUN_TIMEOUT_MS = 30 * 60_000
const MAX_PAGES = 500
const MAX_TRANSACTIONS = 50_000
const INSERT_BATCH_SIZE = 100

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export interface BankSyncDeps {
    now?: Date
    fetchImpl?: EnableBankingFetch
    baseUrl?: string
    psu?: EnableBankingPsu
    retry?: EnableBankingRetryOptions
    timeoutMs?: number
    createClient?: (options: EnableBankingClientOptions) => EnableBankingClient
}

export type BankAccountMapping = {
    bankAccountId: string
    /** Compte AirGap à rattacher ; absent ou null en crée un automatiquement. */
    airgapAccountId?: string | null
    /** Ignore ce compte bancaire lors des prochaines synchronisations. */
    ignore?: boolean
}

export type BankSyncOptions = {
    mode?: BankSyncTrigger
    bankAccountIds?: string[]
    mapping?: BankAccountMapping[]
    /** Historique demandé au premier import (30/90/180 jours). */
    historyDays?: BankHistoryDays
    /**
     * Démarre l'import au lendemain de la dernière écriture du compte AirGap
     * cible, pour ne pas dupliquer un historique déjà importé en CSV.
     * Ignoré si un `syncFromDate` est déjà défini pour le compte bancaire.
     */
    sinceLastTransaction?: boolean
}

export type BankSyncAccountStatus = 'success' | 'failed' | 'skipped'

export type BankSyncAccountResult = {
    bankAccountId: string
    airgapAccountId: string | null
    status: BankSyncAccountStatus
    transactionsSeen: number
    transactionsImported: number
    balance: number | null
    errorCode: BankErrorCode | null
    retryAfterSeconds?: number
    warnings: string[]
}

export type BankSyncResult = {
    runId: string | null
    status: 'success' | 'partial' | 'failed' | 'skipped'
    reason?: 'interval' | 'in_progress'
    nextSyncAt?: Date
    startedAt: Date
    finishedAt: Date
    accounts: BankSyncAccountResult[]
    accountsSynced: number
    transactionsImported: number
    errorCode: BankErrorCode | null
    retryAfterSeconds?: number
}

export type BankSyncRollbackResult = {
    runId: string
    status: 'cancelled' | 'already_cancelled'
    deletedTransactions: number
    affectedAccountIds: string[]
}

type PreparedTransaction = MappedBankTransaction & {
    externalId: string | null
    importSignature: string | null
}

type DedupSets = {
    externalIds: Set<string>
    signatures: Set<string>
}

const startOfUtcDay = (date: Date): Date => new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
))

const formatBankDate = (date: Date): string => date.toISOString().slice(0, 10)

const nextUtcDay = (day: string): Date => {
    const date = new Date(`${day}T00:00:00.000Z`)
    date.setUTCDate(date.getUTCDate() + 1)
    return date
}

/**
 * Dernier jour d'écriture du compte AirGap, au format `YYYY-MM-DD`.
 *
 * Le cast SQL en date évite toute ambiguïté de fuseau : `timestamp without
 * time zone` stocke une heure murale, et le pilote la relit dans le fuseau du
 * serveur. On ne manipule donc que des jours civils.
 */
const getLastTransactionDay = async (
    userId: string,
    accountId: string
): Promise<string | null> => {
    const [row] = await db.select({
        lastDay: sql<string | null>`max(${transactions.date})::date::text`
    })
        .from(transactions)
        .where(and(
            eq(transactions.userId, userId),
            eq(transactions.accountId, accountId)
        ))

    return row?.lastDay ?? null
}

/**
 * Début de la période demandée à la banque.
 *
 * En mode « depuis ma dernière transaction », on reprend le lendemain de la
 * dernière écriture : la journée elle-même est considérée comme déjà couverte
 * par le CSV, et la rejouer créerait des doublons que la déduplication ne sait
 * pas reconnaître (libellés et dates bancaires différents).
 */
const resolveDateFrom = async (
    userId: string,
    bankAccount: BankAccount,
    airgapAccountId: string,
    historyDays: BankHistoryDays,
    sinceLastTransaction: boolean,
    now: Date
): Promise<Date> => {
    if (bankAccount.syncFromDate) return bankAccount.syncFromDate

    const defaultFrom = new Date(now.getTime() - historyDays * DAY_MS)
    if (!sinceLastTransaction) return defaultFrom

    const lastDay = await getLastTransactionDay(userId, airgapAccountId)
    if (!lastDay) return defaultFrom

    const start = nextUtcDay(lastDay)

    // Dernière écriture aujourd'hui ou dans le futur : on reprend au début du
    // jour courant plutôt que de demander une période vide à la banque.
    return start.getTime() > now.getTime() ? startOfUtcDay(now) : start
}

const resolveHistoryDays = (value: BankHistoryDays | undefined): BankHistoryDays =>
    value && (BANK_HISTORY_DAYS as readonly number[]).includes(value)
        ? value
        : BANK_DEFAULT_HISTORY_DAYS

const getActiveSession = async (
    userId: string,
    connectionId: string,
    now: Date
): Promise<BankSession> => {
    const [session] = await db.select()
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connectionId),
            eq(bankSessions.status, 'AUTHORIZED'),
            gt(bankSessions.accessValidUntil, now)
        ))
        .orderBy(desc(bankSessions.accessValidUntil), desc(bankSessions.createdAt))
        .limit(1)

    if (session) return session

    // Aucun consentement utilisable : on reflète l'expiration côté AirGap.
    await db.update(bankSessions)
        .set({ status: 'EXPIRED', updatedAt: now })
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connectionId),
            eq(bankSessions.status, 'AUTHORIZED'),
            lte(bankSessions.accessValidUntil, now)
        ))

    await db.update(bankConnections)
        .set({ status: 'expired', updatedAt: now })
        .where(and(
            eq(bankConnections.id, connectionId),
            eq(bankConnections.userId, userId),
            eq(bankConnections.status, 'active')
        ))

    throw bankError('EB_CONSENT_EXPIRED')
}

/** Évite deux synchronisations simultanées et nettoie les runs abandonnés. */
const assertNoRunningSync = async (
    userId: string,
    connectionId: string,
    now: Date
): Promise<'running' | null> => {
    const [running] = await db.select()
        .from(bankSyncRuns)
        .where(and(
            eq(bankSyncRuns.userId, userId),
            eq(bankSyncRuns.connectionId, connectionId),
            eq(bankSyncRuns.status, 'running')
        ))
        .orderBy(desc(bankSyncRuns.startedAt))
        .limit(1)

    if (!running) return null

    if (now.getTime() - running.startedAt.getTime() <= ACTIVE_RUN_TIMEOUT_MS) {
        return 'running'
    }

    // Processus interrompu : on libère la connexion sans bloquer l'utilisateur.
    await db.update(bankSyncRuns)
        .set({
            status: 'failed',
            finishedAt: now,
            errorCode: 'BANK_SYNC_STALE'
        })
        .where(and(
            eq(bankSyncRuns.id, running.id),
            eq(bankSyncRuns.userId, userId),
            eq(bankSyncRuns.status, 'running')
        ))

    return null
}

const countManualRunsToday = async (
    userId: string,
    connectionId: string,
    now: Date
): Promise<number> => {
    const [row] = await db.select({ count: sql<number>`count(*)::int` })
        .from(bankSyncRuns)
        .where(and(
            eq(bankSyncRuns.userId, userId),
            eq(bankSyncRuns.connectionId, connectionId),
            eq(bankSyncRuns.trigger, 'manual'),
            gte(bankSyncRuns.startedAt, startOfUtcDay(now))
        ))

    return Number(row?.count ?? 0)
}

const getDedupSets = async (userId: string): Promise<DedupSets> => {
    const externalRows = await db.select({ externalId: transactions.externalId })
        .from(transactions)
        .where(and(
            eq(transactions.userId, userId),
            eq(transactions.source, 'enablebanking'),
            isNotNull(transactions.externalId)
        ))

    const signatureRows = await db.select({ signature: transactions.importSignature })
        .from(transactions)
        .where(and(
            eq(transactions.userId, userId),
            isNotNull(transactions.importSignature)
        ))

    return {
        externalIds: new Set(
            externalRows
                .map((row) => row.externalId)
                .filter((value): value is string => Boolean(value))
        ),
        signatures: new Set(
            signatureRows
                .map((row) => row.signature)
                .filter((value): value is string => Boolean(value))
        )
    }
}

const getAccountsToSync = async (
    userId: string,
    connectionId: string,
    sessionId: string,
    options: BankSyncOptions
): Promise<BankAccount[]> => {
    const rows = await db.select()
        .from(bankAccounts)
        .where(and(
            eq(bankAccounts.userId, userId),
            eq(bankAccounts.connectionId, connectionId),
            eq(bankAccounts.bankSessionId, sessionId)
        ))
        .orderBy(asc(bankAccounts.createdAt))

    if (!options.bankAccountIds || options.bankAccountIds.length === 0) return rows

    const requested = new Set(options.bankAccountIds)
    const selected = rows.filter((row) => requested.has(row.id))

    if (selected.length !== requested.size) {
        throw bankError('BANK_ACCOUNT_NOT_FOUND')
    }

    return selected
}

const findMapping = (
    mappings: BankAccountMapping[] | undefined,
    bankAccountId: string
): BankAccountMapping | undefined =>
    mappings?.find((mapping) => mapping.bankAccountId === bankAccountId)

const ensureAirgapAccount = async (
    userId: string,
    bankAccount: BankAccount,
    mapping: BankAccountMapping | undefined,
    now: Date
): Promise<string | null> => {
    const explicitId = mapping?.airgapAccountId ?? undefined

    if (explicitId) {
        const [existing] = await db.select()
            .from(accounts)
            .where(and(eq(accounts.id, explicitId), eq(accounts.userId, userId)))
            .limit(1)

        if (!existing) throw bankError('BANK_INVALID_INPUT')

        const [alreadyLinked] = await db.select({ id: bankAccounts.id })
            .from(bankAccounts)
            .where(and(
                eq(bankAccounts.userId, userId),
                eq(bankAccounts.linkedAccountId, explicitId),
                ne(bankAccounts.id, bankAccount.id)
            ))
            .limit(1)

        if (alreadyLinked) throw bankError('BANK_INVALID_INPUT')

        await db.update(bankAccounts)
            .set({ linkedAccountId: explicitId, status: 'linked', updatedAt: now })
            .where(and(eq(bankAccounts.id, bankAccount.id), eq(bankAccounts.userId, userId)))

        return explicitId
    }

    if (bankAccount.linkedAccountId) {
        const [existing] = await db.select({ id: accounts.id })
            .from(accounts)
            .where(and(
                eq(accounts.id, bankAccount.linkedAccountId),
                eq(accounts.userId, userId)
            ))
            .limit(1)

        if (existing) {
            if (bankAccount.status !== 'linked') {
                await db.update(bankAccounts)
                    .set({ status: 'linked', updatedAt: now })
                    .where(and(eq(bankAccounts.id, bankAccount.id), eq(bankAccounts.userId, userId)))
            }

            return existing.id
        }
    }

    const [created] = await db.insert(accounts).values({
        userId,
        accountName: (bankAccount.name?.trim() || 'Compte bancaire').slice(0, 255),
        accountType: 'courant',
        accountTypeLabel: null,
        balance: '0',
        currency: BANK_SYNC_CURRENCY,
        isArchived: false,
        updatedAt: now
    }).returning()

    if (!created) throw bankError('EB_UNKNOWN')

    await db.update(bankAccounts)
        .set({ linkedAccountId: created.id, status: 'linked', updatedAt: now })
        .where(and(eq(bankAccounts.id, bankAccount.id), eq(bankAccounts.userId, userId)))

    return created.id
}

type BankTransactionsFetch = {
    transactions: unknown[]
    /** Début d'historique réellement couvert par l'appel. */
    dateFrom: Date
    /** Vrai quand la banque a refusé l'historique demandé. */
    truncated: boolean
}

/**
 * Certaines banques (Crédit Mutuel) refusent une période de transactions trop
 * longue. On ne retente que sur une erreur de période explicite, une seule
 * fois et uniquement si l'historique demandé dépasse la période de repli.
 *
 * `WRONG_REQUEST_PARAMETERS` est le code générique d'Enable Banking : Crédit
 * Mutuel l'utilise aussi quand la période demandée est trop longue.
 */
const isHistoryPeriodRejection = (error: unknown): boolean =>
    isEnableBankingError(error)
    && error.code === 'EB_BANK_ERROR'
    && (
        error.upstreamCode === 'WRONG_TRANSACTIONS_PERIOD'
        || error.upstreamCode === 'WRONG_REQUEST_PARAMETERS'
        || error.upstreamCode === 'ASPSP_ERROR'
    )

const fetchTransactionPages = async (
    client: EnableBankingClient,
    bankAccount: BankAccount,
    dateFrom: Date,
    now: Date
): Promise<unknown[]> => {
    const path = `/accounts/${encodeURIComponent(bankAccount.externalAccountUid)}/transactions`
    const dateTo = formatBankDate(now)
    const collected: unknown[] = []
    let continuationKey: string | null = null
    let pages = 0

    do {
        // Le filtre BOOK n'est pas envoyé à la banque : Crédit Mutuel le
        // refuse. `mapBankTransaction` écarte les transactions non
        // comptabilisées (PDNG) après la récupération.
        //
        // Les ASPSP stricts refusent `date_from`/`date_to` quand un
        // `continuation_key` est présent : on n'envoie que la clé pour les
        // pages suivantes (pagination Berlin Group).
        const query = continuationKey
            ? { continuation_key: continuationKey }
            : { date_from: formatBankDate(dateFrom), date_to: dateTo }

        const page = parseBankTransactionsPage(await client.get(path, query))

        collected.push(...page.transactions)
        continuationKey = page.continuationKey
        pages += 1

        if (collected.length > MAX_TRANSACTIONS) {
            throw bankError('EB_UNKNOWN')
        }
    } while (continuationKey && pages < MAX_PAGES)

    if (continuationKey) {
        // Trop de pages : on préfère échouer proprement plutôt que tronquer
        // silencieusement l'historique du compte.
        throw bankError('EB_UNKNOWN')
    }

    return collected
}

const fetchAllTransactions = async (
    client: EnableBankingClient,
    bankAccount: BankAccount,
    dateFrom: Date,
    now: Date
): Promise<BankTransactionsFetch> => {
    try {
        return {
            transactions: await fetchTransactionPages(client, bankAccount, dateFrom, now),
            dateFrom,
            truncated: false
        }
    } catch (error) {
        const fallbackFrom = new Date(now.getTime() - FALLBACK_HISTORY_DAYS * DAY_MS)

        if (!isHistoryPeriodRejection(error) || dateFrom.getTime() >= fallbackFrom.getTime()) {
            throw error
        }

        return {
            transactions: await fetchTransactionPages(client, bankAccount, fallbackFrom, now),
            dateFrom: fallbackFrom,
            truncated: true
        }
    }
}

const getBookedBalance = async (
    client: EnableBankingClient,
    bankAccount: BankAccount
): Promise<BankBalance | null> => {
    const path = `/accounts/${encodeURIComponent(bankAccount.externalAccountUid)}/balances`
    const balances = parseBankBalances(await client.get(path))
    const booked = pickBookedBalance(balances, BANK_SYNC_CURRENCY)

    return booked?.currency === BANK_SYNC_CURRENCY ? booked : null
}

const computeNetMovement = async (tx: DbTransaction, accountId: string): Promise<number> => {
    const [row] = await tx.select({
        net: sql<string>`COALESCE(SUM(
            CASE
                WHEN ${transactions.typeTransaction} = 'revenu' THEN ${transactions.amount}::numeric
                WHEN ${transactions.typeTransaction} = 'transfert' AND ${transactions.transferDirection} = 'in' THEN ${transactions.amount}::numeric
                ELSE -${transactions.amount}::numeric
            END
        ), 0)`
    })
        .from(transactions)
        .where(eq(transactions.accountId, accountId))

    return Number(row?.net ?? 0)
}

const insertTransactions = async (
    tx: DbTransaction,
    userId: string,
    accountId: string,
    prepared: PreparedTransaction[],
    now: Date,
    syncRunId: string
): Promise<number> => {
    let imported = 0

    for (let index = 0; index < prepared.length; index += INSERT_BATCH_SIZE) {
        const batch = prepared.slice(index, index + INSERT_BATCH_SIZE)

        if (batch.length === 0) continue

        await tx.insert(transactions).values(batch.map((transaction) => ({
            userId,
            accountId,
            typeTransaction: transaction.typeTransaction,
            description: encryptText(transaction.description),
            devise: transaction.currency,
            amount: transaction.amount,
            recurrence: 'Aucune',
            startRecurrence: transaction.date,
            date: transaction.date,
            source: 'enablebanking',
            externalId: transaction.externalId,
            importSignature: transaction.importSignature,
            syncRunId,
            createdAt: now,
            updatedAt: now
        })))

        imported += batch.length
    }

    return imported
}

const prepareTransactions = (
    rawTransactions: unknown[],
    bankAccount: BankAccount,
    accountId: string,
    dedup: DedupSets,
    warnings: Set<string>
): PreparedTransaction[] => {
    const prepared: PreparedTransaction[] = []
    const seenExternalIds = new Set<string>()
    const seenSignatures = new Set<string>()
    const occurrences = new Map<string, number>()

    for (const raw of rawTransactions) {
        const mapped = mapBankTransaction(raw, {
            preferredCurrency: BANK_SYNC_CURRENCY,
            defaultCurrency: bankAccount.currency ?? BANK_SYNC_CURRENCY
        })

        if (!mapped.ok) {
            if (mapped.reason === 'unsupported_currency') {
                warnings.add('BANK_SYNC_UNSUPPORTED_CURRENCY')
            }
            continue
        }

        const externalId = buildBankExternalId(
            bankAccount.identificationHash,
            mapped.value.externalId
        )

        if (externalId) {
            if (dedup.externalIds.has(externalId) || seenExternalIds.has(externalId)) continue

            seenExternalIds.add(externalId)
            prepared.push({ ...mapped.value, externalId, importSignature: null })
            continue
        }

        // Repli documenté : signature d'import, avec occurrence pour distinguer
        // deux opérations identiques le même jour. Le libellé brut reste stable
        // d'un passage à l'autre tant que l'ordre de l'API l'est.
        const occurrenceKey = [
            formatBankDate(mapped.value.date),
            String(mapped.value.signedAmount),
            mapped.value.description.toLowerCase(),
            accountId
        ].join('|')
        const occurrence = occurrences.get(occurrenceKey) ?? 0
        occurrences.set(occurrenceKey, occurrence + 1)

        const signature = transactionSignature(
            mapped.value.date,
            mapped.value.signedAmount,
            mapped.value.description,
            { accountId, occurrence }
        )

        if (dedup.signatures.has(signature) || seenSignatures.has(signature)) continue

        seenSignatures.add(signature)
        prepared.push({ ...mapped.value, externalId: null, importSignature: signature })
    }

    return prepared
}

const syncOneAccount = async (
    userId: string,
    bankAccount: BankAccount,
    mapping: BankAccountMapping | undefined,
    client: EnableBankingClient,
    dedup: DedupSets,
    now: Date,
    historyDays: BankHistoryDays,
    sinceLastTransaction: boolean,
    syncRunId: string
): Promise<BankSyncAccountResult> => {
    const baseResult: BankSyncAccountResult = {
        bankAccountId: bankAccount.id,
        airgapAccountId: bankAccount.linkedAccountId,
        status: 'failed',
        transactionsSeen: 0,
        transactionsImported: 0,
        balance: null,
        errorCode: null,
        warnings: []
    }

    if (bankAccount.status === 'ignored'
        && mapping?.ignore !== false
        && !mapping?.airgapAccountId) {
        return { ...baseResult, status: 'skipped' }
    }

    if (mapping?.ignore) {
        await db.update(bankAccounts)
            .set({ status: 'ignored', updatedAt: now })
            .where(and(eq(bankAccounts.id, bankAccount.id), eq(bankAccounts.userId, userId)))

        return { ...baseResult, status: 'skipped' }
    }

    if (bankAccount.currency && bankAccount.currency !== BANK_SYNC_CURRENCY) {
        return {
            ...baseResult,
            status: 'skipped',
            errorCode: 'BANK_SYNC_UNSUPPORTED_CURRENCY',
            warnings: ['BANK_SYNC_UNSUPPORTED_CURRENCY']
        }
    }

    const airgapAccountId = await ensureAirgapAccount(userId, bankAccount, mapping, now)
    if (!airgapAccountId) {
        return { ...baseResult, status: 'skipped' }
    }

    const warnings = new Set<string>()
    const dateFrom = await resolveDateFrom(
        userId,
        bankAccount,
        airgapAccountId,
        historyDays,
        sinceLastTransaction,
        now
    )

    let balance: BankBalance | null = null
    try {
        balance = await getBookedBalance(client, bankAccount)
    } catch (error) {
        const payload = toBankErrorPayload(error)
        warnings.add(payload.code)
    }

    const transactionsFetch = await fetchAllTransactions(client, bankAccount, dateFrom, now)
    if (transactionsFetch.truncated) {
        warnings.add('BANK_SYNC_HISTORY_REDUCED')
    }
    const prepared = prepareTransactions(
        transactionsFetch.transactions,
        bankAccount,
        airgapAccountId,
        dedup,
        warnings
    )

    const imported = await db.transaction(async (tx) => {
        const [airgapAccount] = await tx.select({ id: accounts.id })
            .from(accounts)
            .where(and(eq(accounts.id, airgapAccountId), eq(accounts.userId, userId)))
            .limit(1)

        if (!airgapAccount) throw bankError('BANK_INVALID_INPUT')

        const inserted = await insertTransactions(tx, userId, airgapAccountId, prepared, now, syncRunId)

        // Le solde initial absorbe l'historique non importé (antérieur à
        // syncFromDate) : le solde courant AirGap égale alors le solde bancaire.
        if (balance) {
            const netMovement = await computeNetMovement(tx, airgapAccountId)
            const openingBalance = calculateOpeningBalance(balance.amount, netMovement)

            await tx.update(accounts)
                .set({ balance: openingBalance.toFixed(3), updatedAt: now })
                .where(and(eq(accounts.id, airgapAccountId), eq(accounts.userId, userId)))
        }

        await tx.update(bankAccounts)
            .set({
                linkedAccountId: airgapAccountId,
                status: 'linked',
                syncFromDate: bankAccount.syncFromDate ?? transactionsFetch.dateFrom,
                lastBalance: balance ? roundBankAmount(balance.amount).toFixed(3) : bankAccount.lastBalance,
                updatedAt: now
            })
            .where(and(eq(bankAccounts.id, bankAccount.id), eq(bankAccounts.userId, userId)))

        return inserted
    })

    // Les identifiants ne rejoignent les ensembles de déduplication qu'après
    // le commit : un échec de l'insertion ne doit pas masquer un doublon futur.
    for (const transaction of prepared) {
        if (transaction.externalId) dedup.externalIds.add(transaction.externalId)
        if (transaction.importSignature) dedup.signatures.add(transaction.importSignature)
    }

    return {
        ...baseResult,
        airgapAccountId,
        status: 'success',
        transactionsSeen: transactionsFetch.transactions.length,
        transactionsImported: imported,
        balance: balance ? roundBankAmount(balance.amount) : null,
        warnings: [...warnings]
    }
}

const markConsentExpired = async (
    userId: string,
    connectionId: string,
    sessionId: string,
    now: Date
): Promise<void> => {
    await db.update(bankSessions)
        .set({ status: 'EXPIRED', updatedAt: now })
        .where(and(
            eq(bankSessions.id, sessionId),
            eq(bankSessions.userId, userId)
        ))

    await db.update(bankConnections)
        .set({ status: 'expired', updatedAt: now })
        .where(and(
            eq(bankConnections.id, connectionId),
            eq(bankConnections.userId, userId)
        ))
}

const finalizeRun = async (
    runId: string,
    values: {
        status: 'success' | 'partial' | 'failed'
        finishedAt: Date
        accountsSynced: number
        transactionsImported: number
        errorCode: string | null
    }
): Promise<void> => {
    await db.update(bankSyncRuns)
        .set(values)
        .where(and(eq(bankSyncRuns.id, runId), eq(bankSyncRuns.status, 'running')))
}

const skippedResult = (
    now: Date,
    reason: 'interval' | 'in_progress',
    nextSyncAt?: Date
): BankSyncResult => ({
    runId: null,
    status: 'skipped',
    reason,
    nextSyncAt,
    startedAt: now,
    finishedAt: now,
    accounts: [],
    accountsSynced: 0,
    transactionsImported: 0,
    errorCode: null
})

/**
 * Synchronise les comptes, soldes et transactions Enable Banking.
 *
 * - une seule synchronisation à la fois par connexion ;
 * - 4 synchronisations manuelles par jour, automatiques au plus toutes les 6 h ;
 * - un échec par compte n'annule pas les autres comptes ;
 * - seules les transactions BOOK en EUR sont importées : le filtre est
 *   appliqué côté AirGap car certaines banques refusent `transaction_status` ;
 * - repli automatique sur 30 jours si la banque refuse une période plus longue ;
 * - déduplication par externalId, puis importSignature en repli ;
 * - option `sinceLastTransaction` : reprise au lendemain de la dernière
 *   écriture du compte cible, pour ne pas dupliquer un historique CSV ;
 * - solde initial recalé pour que le solde AirGap égale le solde bancaire.
 */
export const syncBankAccounts = async (
    userId: string,
    options: BankSyncOptions = {},
    deps: BankSyncDeps = {}
): Promise<BankSyncResult> => {
    const now = deps.now ?? new Date()
    const mode = options.mode ?? 'manual'
    const historyDays = resolveHistoryDays(options.historyDays)

    const connection = await getBankConnection(userId)
    if (!connection) throw bankError('BANK_NOT_CONFIGURED')

    if (connection.status === 'expired' || connection.status === 'revoked') {
        throw bankError('EB_CONSENT_EXPIRED')
    }

    if (connection.status !== 'active') {
        throw bankError('BANK_NOT_VERIFIED')
    }

    const session = await getActiveSession(userId, connection.id, now)
    const running = await assertNoRunningSync(userId, connection.id, now)

    if (running) {
        if (mode === 'auto') return skippedResult(now, 'in_progress')

        throw bankError('BANK_SYNC_IN_PROGRESS')
    }

    if (mode === 'auto' && session.lastSyncedAt) {
        const nextSyncAt = new Date(
            session.lastSyncedAt.getTime() + BANK_SYNC_MIN_INTERVAL_HOURS * 60 * 60_000
        )

        if (nextSyncAt.getTime() > now.getTime()) {
            return skippedResult(now, 'interval', nextSyncAt)
        }
    }

    if (mode === 'manual' && await countManualRunsToday(userId, connection.id, now) >= BANK_SYNC_MAX_PER_DAY) {
        const nextDay = startOfUtcDay(new Date(now.getTime() + DAY_MS))
        const retryAfterSeconds = Math.max(1, Math.ceil((nextDay.getTime() - now.getTime()) / 1000))

        throw bankError('BANK_SYNC_RATE_LIMITED', { retryAfterSec: retryAfterSeconds })
    }

    const bankAccountsToSync = await getAccountsToSync(userId, connection.id, session.id, options)
    if (bankAccountsToSync.length === 0) throw bankError('EB_NO_ACCOUNTS')

    const privateKeyPem = decryptEnableBankingPrivateKey(connection.encryptedPrivateKey)
    const createClient = deps.createClient ?? createEnableBankingClient
    const client = createClient({
        appId: connection.appId,
        privateKeyPem,
        psu: deps.psu,
        fetchImpl: deps.fetchImpl,
        baseUrl: deps.baseUrl,
        timeoutMs: deps.timeoutMs,
        retry: deps.retry
    })

    const dedup = await getDedupSets(userId)

    // Réclamation atomique du run : l'index unique partiel
    // (connectionId WHERE status = 'running') ferme la course entre le
    // planificateur, l'ouverture de l'application et l'écran de mapping.
    // Un conflit signifie qu'une synchronisation vient de démarrer.
    const [run] = await db.insert(bankSyncRuns).values({
        userId,
        connectionId: connection.id,
        bankSessionId: session.id,
        trigger: mode,
        startedAt: now,
        status: 'running'
    }).onConflictDoNothing().returning()

    if (!run) {
        if (mode === 'auto') return skippedResult(now, 'in_progress')

        throw bankError('BANK_SYNC_IN_PROGRESS')
    }

    const results: BankSyncAccountResult[] = []
    const startedAt = now

    try {
        for (const bankAccount of bankAccountsToSync) {
            const mapping = findMapping(options.mapping, bankAccount.id)

            try {
                results.push(await syncOneAccount(
                    userId,
                    bankAccount,
                    mapping,
                    client,
                    dedup,
                    now,
                    historyDays,
                    options.sinceLastTransaction === true,
                    run.id
                ))
            } catch (error) {
                const payload = toBankErrorPayload(error)
                const code = payload.code

                if (code === 'EB_CONSENT_EXPIRED') {
                    await markConsentExpired(userId, connection.id, session.id, now)
                    throw error
                }

                if (code === 'EB_KEY_INVALID') {
                    await db.update(bankConnections)
                        .set({ status: 'error', updatedAt: now })
                        .where(and(
                            eq(bankConnections.id, connection.id),
                            eq(bankConnections.userId, userId)
                        ))
                    throw error
                }

                // Échec isolé : les autres comptes continuent.
                results.push({
                    bankAccountId: bankAccount.id,
                    airgapAccountId: bankAccount.linkedAccountId,
                    status: 'failed',
                    transactionsSeen: 0,
                    transactionsImported: 0,
                    balance: null,
                    errorCode: code,
                    retryAfterSeconds: payload.retryAfterSeconds,
                    warnings: []
                })
            }
        }

        const successCount = results.filter((result) => result.status === 'success').length
        const failedResults = results.filter((result) => result.status === 'failed')
        const transactionsImported = results.reduce(
            (total, result) => total + result.transactionsImported,
            0
        )
        const status = successCount > 0
            ? (failedResults.length > 0 ? 'partial' : 'success')
            : (failedResults.length > 0 ? 'failed' : 'success')
        const errorCode = failedResults[0]?.errorCode ?? null
        const retryAfterSeconds = failedResults
            .map((result) => result.retryAfterSeconds)
            .filter((value): value is number => value !== undefined)
            .sort((a, b) => b - a)[0]
        const finishedAt = new Date()

        await finalizeRun(run.id, {
            status,
            finishedAt,
            accountsSynced: successCount,
            transactionsImported,
            errorCode
        })

        if (successCount > 0) {
            await db.update(bankSessions)
                .set({ lastSyncedAt: now, updatedAt: now })
                .where(and(
                    eq(bankSessions.id, session.id),
                    eq(bankSessions.userId, userId)
                ))
        }

        await db.update(bankConnections)
            .set({ updatedAt: now })
            .where(and(
                eq(bankConnections.id, connection.id),
                eq(bankConnections.userId, userId)
            ))

        return {
            runId: run.id,
            status,
            startedAt,
            finishedAt,
            accounts: results,
            accountsSynced: successCount,
            transactionsImported,
            errorCode,
            retryAfterSeconds
        }
    } catch (error) {
        const payload = toBankErrorPayload(error)
        const finishedAt = new Date()

        await finalizeRun(run.id, {
            status: 'failed',
            finishedAt,
            accountsSynced: results.filter((result) => result.status === 'success').length,
            transactionsImported: results.reduce(
                (total, result) => total + result.transactionsImported,
                0
            ),
            errorCode: payload.code
        }).catch(() => undefined)

        throw error
    }
}

export type BankAutoSyncSummary = {
    /** Connexions actives examinées. */
    connections: number
    /** Runs terminés, y compris partiels. */
    synced: number
    /** Runs ignorés (intervalle de 6 h ou synchronisation déjà en cours). */
    skipped: number
    /** Connexions en échec, sans impact sur les autres. */
    failed: number
}

/**
 * Synchronisation automatique de toutes les connexions actives.
 *
 * Utilisée par la tâche planifiée `bank:sync`. Une connexion dont le
 * consentement a expiré est marquée `expired` par `syncBankAccounts` et sort
 * donc du lot suivant. Aucune donnée bancaire ni personnelle n'est journalisée.
 */
export const syncAllBankConnections = async (
    options: { now?: Date, deps?: BankSyncDeps } = {}
): Promise<BankAutoSyncSummary> => {
    const now = options.now ?? options.deps?.now ?? new Date()
    const rows = await db.select({ userId: bankConnections.userId })
        .from(bankConnections)
        .where(eq(bankConnections.status, 'active'))

    const userIds = [...new Set(rows.map((row) => row.userId))]
    const summary: BankAutoSyncSummary = {
        connections: userIds.length,
        synced: 0,
        skipped: 0,
        failed: 0
    }

    for (const userId of userIds) {
        try {
            const result = await syncBankAccounts(
                userId,
                { mode: 'auto' },
                { ...options.deps, now }
            )

            if (result.status === 'skipped') summary.skipped += 1
            else if (result.status === 'failed') summary.failed += 1
            else summary.synced += 1
        } catch (error) {
            summary.failed += 1
            // Code métier uniquement : jamais d'IBAN, de libellé ni d'identifiant bancaire.
            console.warn('[bank] synchronisation automatique échouée', toBankErrorPayload(error).code)
        }
    }

    return summary
}

/** Dernières synchronisations, pour l'écran Paramètres et le support. */
export const getRecentBankSyncRuns = async (userId: string, limit = 10) => {
    return await db.select()
        .from(bankSyncRuns)
        .where(eq(bankSyncRuns.userId, userId))
        .orderBy(desc(bankSyncRuns.startedAt))
        .limit(Math.min(Math.max(limit, 1), 50))
}

/**
 * Annule un lot d'import sans toucher aux autres synchronisations.
 *
 * Seules les transactions rattachées à ce run sont supprimées. Les comptes
 * AirGap créés automatiquement sont conservés (vides s'ils n'ont plus de
 * mouvement) et le solde initial est recalculé à partir du dernier solde
 * bancaire connu afin de rester cohérent. `syncFromDate` est remis à zéro pour
 * permettre de choisir un nouvel historique lors du prochain import.
 */
export const rollbackBankSyncRun = async (
    userId: string,
    runId: string,
    now: Date = new Date()
): Promise<BankSyncRollbackResult> => {
    const [run] = await db.select()
        .from(bankSyncRuns)
        .where(and(
            eq(bankSyncRuns.id, runId),
            eq(bankSyncRuns.userId, userId)
        ))
        .limit(1)

    if (!run) throw bankError('BANK_SYNC_RUN_NOT_FOUND')
    if (run.status === 'running') throw bankError('BANK_SYNC_IN_PROGRESS')

    if (run.status === 'cancelled') {
        return {
            runId,
            status: 'already_cancelled',
            deletedTransactions: 0,
            affectedAccountIds: []
        }
    }

    return await db.transaction(async (tx) => {
        const rows = await tx.select({ id: transactions.id })
            .from(transactions)
            .where(and(
                eq(transactions.userId, userId),
                eq(transactions.source, 'enablebanking'),
                eq(transactions.syncRunId, runId)
            ))

        const transactionIds = rows.map((row) => row.id)

        if (transactionIds.length > 0) {
            await tx.delete(assoTransactionsCategories)
                .where(inArray(assoTransactionsCategories.transactionId, transactionIds))
        }

        const deleted = await tx.delete(transactions)
            .where(and(
                eq(transactions.userId, userId),
                eq(transactions.source, 'enablebanking'),
                eq(transactions.syncRunId, runId)
            ))
            .returning({ accountId: transactions.accountId })

        const affectedAccountIds = [...new Set(
            deleted
                .map((row) => row.accountId)
                .filter((value): value is string => Boolean(value))
        )]

        if (affectedAccountIds.length > 0) {
            const bankRows = await tx.select({
                id: bankAccounts.id,
                linkedAccountId: bankAccounts.linkedAccountId,
                lastBalance: bankAccounts.lastBalance
            })
                .from(bankAccounts)
                .where(and(
                    eq(bankAccounts.userId, userId),
                    inArray(bankAccounts.linkedAccountId, affectedAccountIds)
                ))

            for (const accountId of affectedAccountIds) {
                const netMovement = await computeNetMovement(tx, accountId)
                const bankRow = bankRows.find((row) => row.linkedAccountId === accountId)

                if (bankRow?.lastBalance !== null && bankRow?.lastBalance !== undefined) {
                    const openingBalance = calculateOpeningBalance(Number(bankRow.lastBalance), netMovement)

                    await tx.update(accounts)
                        .set({ balance: openingBalance.toFixed(3), updatedAt: now })
                        .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
                }
            }

            await tx.update(bankAccounts)
                .set({ syncFromDate: null, updatedAt: now })
                .where(and(
                    eq(bankAccounts.userId, userId),
                    inArray(bankAccounts.linkedAccountId, affectedAccountIds)
                ))
        }

        await tx.update(bankSyncRuns)
            .set({
                status: 'cancelled',
                finishedAt: now
            })
            .where(and(
                eq(bankSyncRuns.id, runId),
                eq(bankSyncRuns.userId, userId)
            ))

        return {
            runId,
            status: 'cancelled' as const,
            deletedTransactions: deleted.length,
            affectedAccountIds
        }
    })
}

/** Indique si un consentement actif permet de synchroniser. */
export const hasActiveBankConsent = async (userId: string, now = new Date()): Promise<boolean> => {
    const connection = await getBankConnection(userId)
    if (!connection) return false

    const [session] = await db.select({ id: bankSessions.id })
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connection.id),
            eq(bankSessions.status, 'AUTHORIZED'),
            gt(bankSessions.accessValidUntil, now)
        ))
        .limit(1)

    return Boolean(session)
}
