import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { bankAccounts, bankConnections, bankSessions, users } from '~~/drizzle/schema'
import { resetDb } from '../helpers/db'
import { startEnableBankingTestServer } from '../helpers/enableBankingServer'

const bankServer = await startEnableBankingTestServer()

await setup({
    server: true,
    env: {
        NUXT_BANK_SYNC_API_BASE_URL: bankServer.url
    }
})

type JsonObject = Record<string, unknown>

const readJson = async <T = JsonObject>(response: Response): Promise<T> => {
    const text = await response.text()
    return (text ? JSON.parse(text) : null) as T
}

class ApiClient {
    private cookies = new Map<string, string>()

    get cookieHeader(): string {
        return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
    }

    private setCookieHeader(header: string): void {
        for (const part of header.split(';')) {
            const separator = part.indexOf('=')
            if (separator <= 0) continue

            const name = part.slice(0, separator).trim()
            const value = part.slice(separator + 1).trim()

            if (!value || /max-age=0/i.test(part)) {
                this.cookies.delete(name)
            } else {
                this.cookies.set(name, value)
            }
        }
    }

    async request(path: string, options: RequestInit = {}): Promise<Response> {
        const headers = new Headers(options.headers)

        if (this.cookies.size > 0) headers.set('cookie', this.cookieHeader)
        if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json')

        const response = await fetch(url(path), { ...options, headers })
        const setCookie = response.headers.get('set-cookie')
        if (setCookie) this.setCookieHeader(setCookie)

        return response
    }

    async json<T = JsonObject>(path: string, options: RequestInit = {}): Promise<{ status: number, body: T }> {
        const response = await this.request(path, options)
        return { status: response.status, body: await readJson<T>(response) }
    }

    post<T = JsonObject>(path: string, body: unknown): Promise<{ status: number, body: T }> {
        return this.json<T>(path, { method: 'POST', body: JSON.stringify(body) })
    }

    delete<T = JsonObject>(path: string, body?: unknown): Promise<{ status: number, body: T }> {
        return this.json<T>(path, {
            method: 'DELETE',
            ...(body === undefined ? {} : { body: JSON.stringify(body) })
        })
    }

    get<T = JsonObject>(path: string): Promise<{ status: number, body: T }> {
        return this.json<T>(path)
    }
}

const password = 'mot-de-passe-bank-lifecycle-e2e'

const register = async (label: string): Promise<{ client: ApiClient, email: string }> => {
    const client = new ApiClient()
    const email = `bank-lifecycle-${label}-${Date.now()}-${randomUUID()}@example.com`
    const result = await client.post('/api/auth/register', {
        name: `Lifecycle ${label}`,
        email,
        password
    })
    expect(result.status).toBe(200)
    return { client, email }
}

const credentialsBody = () => ({
    appId: randomUUID(),
    environment: 'SANDBOX',
    mode: 'assisted'
})

const callbackPath = (query: Record<string, string>): string =>
    `/api/bank/enablebanking/callback?${new URLSearchParams(query).toString()}`

const connectBank = async (client: ApiClient): Promise<void> => {
    const credentials = await client.post('/api/bank/enablebanking/credentials', credentialsBody())
    expect(credentials.status).toBe(200)

    const verify = await client.post('/api/bank/enablebanking/verify', {})
    expect(verify.status).toBe(200)

    const connect = await client.post('/api/bank/enablebanking/connect', {
        aspspName: 'Mock ASPSP',
        aspspCountry: 'FR'
    })
    expect(connect.status).toBe(200)

    const callback = await client.request(callbackPath({
        code: 'code-e2e',
        state: bankServer.lastState()
    }), { redirect: 'manual' })

    expect(callback.status).toBe(302)
    expect(callback.headers.get('location')).toBe('/bank-sync?step=mapping')
}

const getUserId = async (email: string): Promise<string> => {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email))
    if (!user) throw new Error('Utilisateur E2E introuvable')
    return user.id
}

describe('E2E connexion bancaire — cycle de vie', () => {
    beforeAll(async () => {
        await resetDb()
    })

    afterAll(async () => {
        await bankServer.close()
    })

    it('refuse les requêtes non authentifiées', async () => {
        const client = new ApiClient()

        const disconnect = await client.delete('/api/bank/enablebanking/connection')
        expect(disconnect.status).toBe(401)

        const unlink = await client.delete(`/api/bank/enablebanking/accounts/${randomUUID()}`)
        expect(unlink.status).toBe(401)

        const reconnect = await client.post('/api/bank/enablebanking/reconnect', {})
        expect(reconnect.status).toBe(401)
    })

    it('isole les connexions entre utilisateurs', async () => {
        const alice = await register('idor-a')
        await connectBank(alice.client)
        const aliceId = await getUserId(alice.email)

        const [aliceAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, aliceId))

        expect(aliceAccount).toBeDefined()

        const bob = await register('idor-b')
        const unlink = await bob.client.delete(`/api/bank/enablebanking/accounts/${aliceAccount?.id}`)
        expect(unlink.status).toBe(404)

        const disconnect = await bob.client.delete('/api/bank/enablebanking/connection')
        expect(disconnect.status).toBe(200)
        expect(disconnect.body.disconnected).toBe(false)

        const remaining = await db.select().from(bankConnections)
            .where(eq(bankConnections.userId, aliceId))
        expect(remaining).toHaveLength(1)

        // Bob n'a aucune connexion : il ne peut ni lister les comptes d'Alice,
        // ni relancer son consentement, ni synchroniser ses comptes.
        const accounts = await bob.client.get('/api/bank/enablebanking/accounts')
        expect(accounts.status).toBe(400)
        expect((accounts.body as { data?: { code?: string } }).data?.code).toBe('BANK_NOT_CONFIGURED')

        const aspsps = await bob.client.get('/api/bank/enablebanking/aspsps?country=FR')
        expect(aspsps.status).toBe(400)
        expect((aspsps.body as { data?: { code?: string } }).data?.code).toBe('BANK_NOT_CONFIGURED')

        const reconnect = await bob.client.post('/api/bank/enablebanking/reconnect', {})
        expect(reconnect.status).toBe(400)
        expect((reconnect.body as { data?: { code?: string } }).data?.code).toBe('BANK_NOT_CONFIGURED')

        const sync = await bob.client.post('/api/bank/enablebanking/sync', {
            bankAccountIds: [aliceAccount?.id],
            historyDays: 90
        })
        expect(sync.status).toBe(400)
        expect((sync.body as { data?: { code?: string } }).data?.code).toBe('BANK_NOT_CONFIGURED')

        const runs = await bob.client.get<{ runs: unknown[] }>('/api/bank/enablebanking/sync/runs')
        expect(runs.status).toBe(200)
        expect(runs.body.runs).toEqual([])
    })

    it('reconnecte, délie un compte et déconnecte sans doublon', async () => {
        const alice = await register('parcours')
        await connectBank(alice.client)
        const aliceId = await getUserId(alice.email)

        const [firstAccount] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, aliceId))
            .limit(1)

        expect(firstAccount?.linkedAccountId).toBeNull()

        const reconnect = await alice.client.post('/api/bank/enablebanking/reconnect', {})
        expect(reconnect.status).toBe(200)
        expect(String(reconnect.body.url)).toContain('enablebanking.com')

        const callback = await alice.client.request(callbackPath({
            code: 'code-reconnect',
            state: bankServer.lastState()
        }), { redirect: 'manual' })
        expect(callback.status).toBe(302)

        const afterReconnect = await alice.client.get('/api/bank/enablebanking/status')
        expect(afterReconnect.body.accountsCount).toBe(3)

        const accountsAfterReconnect = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.userId, aliceId))
        expect(accountsAfterReconnect).toHaveLength(3)

        const unlink = await alice.client.delete(
            `/api/bank/enablebanking/accounts/${firstAccount?.id}`
        )
        expect(unlink.status).toBe(200)
        expect(unlink.body).toMatchObject({ success: true, unlinked: true })

        const [unlinked] = await db.select()
            .from(bankAccounts)
            .where(eq(bankAccounts.id, firstAccount?.id))
        expect(unlinked?.status).toBe('ignored')
        expect(unlinked?.linkedAccountId).toBeNull()

        const disconnect = await alice.client.delete('/api/bank/enablebanking/connection', {
            deleteImportedTransactions: true
        })
        expect(disconnect.status).toBe(200)
        expect(disconnect.body).toMatchObject({
            success: true,
            disconnected: true,
            revokedSessions: 1
        })

        expect(await db.select().from(bankConnections)
            .where(eq(bankConnections.userId, aliceId))).toHaveLength(0)
        expect(await db.select().from(bankSessions)
            .where(eq(bankSessions.userId, aliceId))).toHaveLength(0)
        expect(await db.select().from(bankAccounts)
            .where(eq(bankAccounts.userId, aliceId))).toHaveLength(0)
    })
})
