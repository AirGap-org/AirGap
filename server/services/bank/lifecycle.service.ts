import { and, eq, sql } from 'drizzle-orm'
import { db } from '#server/db'
import {
    bankAccounts,
    bankConnections,
    bankSessions,
    transactions,
    type BankConnection
} from '~~/drizzle/schema'
import {
    createEnableBankingClient,
    decryptEnableBankingPrivateKey,
    type EnableBankingClient,
    type EnableBankingClientOptions,
    type EnableBankingFetch
} from '#server/utils/enableBanking'
import { bankError } from '#server/utils/bankErrors'
import { getBankConnection } from './connection.service'

/**
 * Cycle de vie d'une connexion bancaire.
 *
 * Ce module ne contient aucune primitive cryptographique : il orchestre la
 * révocation des sessions PSD2, la déconnexion et le déliement d'un compte.
 * Les transactions importées sont conservées par défaut ; seule une demande
 * explicite supprime le lot Enable Banking.
 */

export interface BankLifecycleDeps {
    fetchImpl?: EnableBankingFetch
    createClient?: (options: EnableBankingClientOptions) => EnableBankingClient
    baseUrl?: string
    now?: Date
}

export type BankUnlinkResult = {
    unlinked: true
    /** Compte AirGap qui reste propriétaire des transactions importées. */
    airgapAccountId: string | null
}

export type BankDisconnectOptions = {
    /** Supprime les transactions importées par Enable Banking. */
    deleteImportedTransactions?: boolean
}

export type BankDisconnectResult = {
    disconnected: boolean
    revokedSessions: number
    failedRevocations: number
    deletedTransactions: number
    keptTransactions: number
}

/**
 * Délie un compte bancaire sans toucher aux transactions déjà importées.
 *
 * Le compte passe en `ignored` et perd son rattachement AirGap : les prochaines
 * synchronisations l'ignorent, mais l'utilisateur peut le remapper
 * explicitement. Les transactions restent dans le compte AirGap d'origine.
 */
export const unlinkBankAccount = async (
    userId: string,
    bankAccountId: string,
    deps: BankLifecycleDeps = {}
): Promise<BankUnlinkResult> => {
    const [account] = await db.select()
        .from(bankAccounts)
        .where(and(
            eq(bankAccounts.id, bankAccountId),
            eq(bankAccounts.userId, userId)
        ))
        .limit(1)

    if (!account) {
        throw bankError('BANK_ACCOUNT_NOT_FOUND')
    }

    const now = deps.now ?? new Date()

    await db.update(bankAccounts)
        .set({ status: 'ignored', linkedAccountId: null, updatedAt: now })
        .where(and(
            eq(bankAccounts.id, bankAccountId),
            eq(bankAccounts.userId, userId)
        ))

    return {
        unlinked: true,
        airgapAccountId: account.linkedAccountId
    }
}

const countImportedTransactions = async (userId: string): Promise<number> => {
    const [row] = await db.select({ count: sql<number>`count(*)::int` })
        .from(transactions)
        .where(and(
            eq(transactions.userId, userId),
            eq(transactions.source, 'enablebanking')
        ))

    return Number(row?.count ?? 0)
}

/**
 * Révoque les sessions d'une connexion auprès d'Enable Banking.
 *
 * La révocation est volontairement best-effort : une panne upstream ne doit
 * jamais empêcher l'utilisateur de supprimer ses données locales. Le nombre
 * d'échecs est remonté pour le diagnostic, sans détail sensible.
 */
const revokeBankSessions = async (
    userId: string,
    connection: BankConnection,
    deps: BankLifecycleDeps
): Promise<{ revoked: number, failed: number }> => {
    const sessions = await db.select({ externalSessionId: bankSessions.externalSessionId })
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connection.id)
        ))

    if (sessions.length === 0) {
        return { revoked: 0, failed: 0 }
    }

    let client: EnableBankingClient
    try {
        const privateKeyPem = decryptEnableBankingPrivateKey(connection.encryptedPrivateKey)
        const createClient = deps.createClient ?? createEnableBankingClient
        client = createClient({
            appId: connection.appId,
            privateKeyPem,
            fetchImpl: deps.fetchImpl,
            baseUrl: deps.baseUrl
        })
    } catch {
        // Clé illisible : impossible de s'authentifier, on supprime quand même
        // la connexion locale pour ne pas laisser de secret inutilisable.
        return { revoked: 0, failed: sessions.length }
    }

    let revoked = 0
    let failed = 0

    for (const session of sessions) {
        try {
            await client.delete(`/sessions/${encodeURIComponent(session.externalSessionId)}`)
            revoked += 1
        } catch {
            failed += 1
        }
    }

    return { revoked, failed }
}

/**
 * Déconnecte la banque de l'utilisateur.
 *
 * - révoque les sessions PSD2 (best-effort) ;
 * - supprime la connexion, la clé chiffrée et les rattachements bancaires ;
 * - conserve les transactions importées par défaut, ou les supprime sur
 *   demande explicite (`deleteImportedTransactions`).
 */
export const disconnectBankConnection = async (
    userId: string,
    options: BankDisconnectOptions = {},
    deps: BankLifecycleDeps = {}
): Promise<BankDisconnectResult> => {
    const connection = await getBankConnection(userId)

    if (!connection) {
        return {
            disconnected: false,
            revokedSessions: 0,
            failedRevocations: 0,
            deletedTransactions: 0,
            keptTransactions: 0
        }
    }

    const importedTransactions = await countImportedTransactions(userId)
    const revocation = await revokeBankSessions(userId, connection, deps)
    const deleteImported = options.deleteImportedTransactions === true

    const deletedTransactions = await db.transaction(async (tx) => {
        let deleted = 0

        if (deleteImported) {
            const rows = await tx.delete(transactions)
                .where(and(
                    eq(transactions.userId, userId),
                    eq(transactions.source, 'enablebanking')
                ))
                .returning({ id: transactions.id })

            deleted = rows.length
        }

        // La suppression de la connexion cascade sur les sessions, comptes
        // bancaires, demandes d'autorisation et historiques de synchronisation.
        await tx.delete(bankConnections)
            .where(and(
                eq(bankConnections.id, connection.id),
                eq(bankConnections.userId, userId)
            ))

        return deleted
    })

    return {
        disconnected: true,
        revokedSessions: revocation.revoked,
        failedRevocations: revocation.failed,
        deletedTransactions,
        keptTransactions: deleteImported ? 0 : importedTransactions
    }
}

/**
 * Révoque l'accès bancaire lors de la suppression d'un compte utilisateur.
 *
 * Appelé avant l'anonymisation : mieux vaut retirer le consentement PSD2 même
 * si la suppression locale échoue ensuite. Toute erreur est avalée pour ne pas
 * bloquer la suppression du compte.
 */
export const revokeBankAccessForUser = async (
    userId: string,
    deps: BankLifecycleDeps = {}
): Promise<BankDisconnectResult> => {
    try {
        return await disconnectBankConnection(userId, {
            deleteImportedTransactions: false
        }, deps)
    } catch {
        return {
            disconnected: false,
            revokedSessions: 0,
            failedRevocations: 0,
            deletedTransactions: 0,
            keptTransactions: 0
        }
    }
}
