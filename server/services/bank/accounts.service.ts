import { and, asc, desc, eq, gt } from 'drizzle-orm'
import { db } from '#server/db'
import { accounts, bankAccounts, bankSessions } from '~~/drizzle/schema'
import { decryptText } from '#server/utils/crypto'
import { bankError } from '#server/utils/bankErrors'
import { getBankConnection } from './connection.service'

/**
 * Comptes bancaires de la session courante, prêts pour l'écran de mapping.
 *
 * L'IBAN complet n'est jamais renvoyé : seul un masque des quatre derniers
 * caractères est exposé. Les identifiants Enable Banking (`uid`) restent
 * internes.
 */

export type BankAccountForMapping = {
    id: string
    name: string | null
    ibanMask: string | null
    currency: string | null
    status: string
    lastBalance: number | null
    syncFromDate: Date | null
    linkedAccount: {
        id: string
        accountName: string
    } | null
}

export type BankMappingContext = {
    connection: {
        id: string
        appName: string | null
        environment: string
        status: string
    }
    session: {
        id: string
        aspspName: string
        aspspCountry: string
        accessValidUntil: Date
        status: string
    }
    accounts: BankAccountForMapping[]
}

const maskIban = (encryptedIban: string | null): string | null => {
    if (!encryptedIban) return null

    try {
        const iban = decryptText(encryptedIban).replace(/\s+/g, '').toUpperCase()

        // Un IBAN valide fait 15 à 34 caractères et commence par deux lettres.
        // Une valeur corrompue ou un placeholder de déchiffrement est masqué.
        if (!/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(iban)) return null

        return `•••• ${iban.slice(-4)}`
    } catch {
        // Une valeur corrompue ne doit jamais casser l'écran de mapping.
        return null
    }
}

/**
 * Charge les comptes de la session PSD2 active.
 *
 * Une session expirée renvoie `EB_CONSENT_EXPIRED` : l'UI propose alors la
 * reconnexion au lieu d'afficher une liste vide trompeuse.
 */
export const getBankAccountsForMapping = async (
    userId: string,
    now: Date = new Date()
): Promise<BankMappingContext> => {
    const connection = await getBankConnection(userId)

    if (!connection) throw bankError('BANK_NOT_CONFIGURED')

    const [session] = await db.select()
        .from(bankSessions)
        .where(and(
            eq(bankSessions.userId, userId),
            eq(bankSessions.connectionId, connection.id),
            eq(bankSessions.status, 'AUTHORIZED'),
            gt(bankSessions.accessValidUntil, now)
        ))
        .orderBy(desc(bankSessions.accessValidUntil), desc(bankSessions.createdAt))
        .limit(1)

    if (!session) throw bankError('EB_CONSENT_EXPIRED')

    const rows = await db.select({
        id: bankAccounts.id,
        name: bankAccounts.name,
        iban: bankAccounts.iban,
        currency: bankAccounts.currency,
        status: bankAccounts.status,
        lastBalance: bankAccounts.lastBalance,
        syncFromDate: bankAccounts.syncFromDate,
        linkedAccountId: accounts.id,
        linkedAccountName: accounts.accountName
    })
        .from(bankAccounts)
        .leftJoin(accounts, eq(accounts.id, bankAccounts.linkedAccountId))
        .where(and(
            eq(bankAccounts.userId, userId),
            eq(bankAccounts.connectionId, connection.id),
            eq(bankAccounts.bankSessionId, session.id)
        ))
        .orderBy(asc(bankAccounts.createdAt))

    return {
        connection: {
            id: connection.id,
            appName: connection.appName,
            environment: connection.environment,
            status: connection.status
        },
        session: {
            id: session.id,
            aspspName: session.aspspName,
            aspspCountry: session.aspspCountry,
            accessValidUntil: session.accessValidUntil,
            status: session.status
        },
        accounts: rows.map((row) => ({
            id: row.id,
            name: row.name,
            ibanMask: maskIban(row.iban),
            currency: row.currency,
            status: row.status,
            lastBalance: row.lastBalance === null ? null : Number(row.lastBalance),
            syncFromDate: row.syncFromDate,
            linkedAccount: row.linkedAccountId && row.linkedAccountName
                ? { id: row.linkedAccountId, accountName: row.linkedAccountName }
                : null
        }))
    }
}
