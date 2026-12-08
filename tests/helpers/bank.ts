import { randomUUID } from 'node:crypto'
import { db } from '#server/db'
import {
    bankAccounts,
    bankAuthRequests,
    bankConnections,
    bankSessions,
    type BankAuthRequest,
    type BankConnection,
    type BankConnectionStatus,
    type BankEnvironment,
    type BankSession,
    type BankSessionStatus
} from '~~/drizzle/schema'
import { encryptEnableBankingPrivateKey, parseEnableBankingPrivateKey } from '#server/utils/enableBanking'
import { generateBankAuthState, hashBankAuthState } from '#server/utils/bankConsent'
import { encryptText } from '#server/utils/crypto'
import { createAppId, TEST_PRIVATE_KEY_PEM } from './enableBanking'

export const TEST_REDIRECT_URL = 'http://localhost:3000/api/bank/enablebanking/callback'
export const DAY_MS = 24 * 60 * 60 * 1000

export const createBankConnection = async (
    userId: string,
    overrides: Partial<typeof bankConnections.$inferInsert> & { rawPrivateKeyPem?: string } = {}
): Promise<BankConnection> => {
    const { rawPrivateKeyPem, ...values } = overrides
    const keyPem = rawPrivateKeyPem ?? TEST_PRIVATE_KEY_PEM
    const details = parseEnableBankingPrivateKey(keyPem)

    const [connection] = await db.insert(bankConnections).values({
        userId,
        provider: 'enablebanking',
        environment: 'SANDBOX' as BankEnvironment,
        appId: createAppId(),
        encryptedPrivateKey: encryptEnableBankingPrivateKey(keyPem),
        keyFingerprint: details.keyFingerprint,
        redirectUrl: TEST_REDIRECT_URL,
        status: 'pending' as BankConnectionStatus,
        ...values
    }).returning()

    if (!connection) throw new Error('Connexion bancaire non créée')

    return connection
}

/** Connexion volontairement corrompue, pour tester le refus de déchiffrement. */
export const createCorruptedBankConnection = async (userId: string): Promise<BankConnection> => {
    const [connection] = await db.insert(bankConnections).values({
        userId,
        provider: 'enablebanking',
        environment: 'SANDBOX',
        appId: createAppId(),
        encryptedPrivateKey: encryptText('clé-invalide'),
        keyFingerprint: '0'.repeat(64),
        redirectUrl: TEST_REDIRECT_URL,
        status: 'pending'
    }).returning()

    if (!connection) throw new Error('Connexion bancaire non créée')

    return connection
}

export const createBankAuthRequest = async (
    userId: string,
    connectionId: string,
    overrides: Partial<typeof bankAuthRequests.$inferInsert> & { rawState?: string } = {}
): Promise<{ request: BankAuthRequest, state: string }> => {
    const { rawState, ...values } = overrides
    const state = rawState ?? generateBankAuthState()

    const [request] = await db.insert(bankAuthRequests).values({
        userId,
        connectionId,
        stateHash: hashBankAuthState(state),
        aspspName: 'Mock ASPSP',
        aspspCountry: 'FR',
        expiresAt: new Date(Date.now() + 10 * 60_000),
        ...values
    }).returning()

    if (!request) throw new Error("Demande d'autorisation non créée")

    return { request, state }
}

export const createBankSession = async (
    userId: string,
    connectionId: string,
    overrides: Partial<typeof bankSessions.$inferInsert> = {}
): Promise<BankSession> => {
    const [session] = await db.insert(bankSessions).values({
        userId,
        connectionId,
        externalSessionId: randomUUID(),
        aspspName: 'Mock ASPSP',
        aspspCountry: 'FR',
        accessValidUntil: new Date(Date.now() + 90 * DAY_MS),
        status: 'AUTHORIZED' as BankSessionStatus,
        ...overrides
    }).returning()

    if (!session) throw new Error('Session bancaire non créée')

    return session
}

export const createBankAccount = async (
    userId: string,
    connectionId: string,
    overrides: Partial<typeof bankAccounts.$inferInsert> = {}
) => {
    const [account] = await db.insert(bankAccounts).values({
        userId,
        connectionId,
        externalAccountUid: randomUUID(),
        identificationHash: `fake:${Buffer.from(randomUUID()).toString('base64')}`,
        name: 'Compte bancaire test',
        currency: 'EUR',
        status: 'linked',
        ...overrides
    }).returning()

    if (!account) throw new Error('Compte bancaire non créé')

    return account
}
