import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { bankEvents, users } from '~~/drizzle/schema'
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
    email = ''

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

    get<T = JsonObject>(path: string): Promise<{ status: number, body: T }> {
        return this.json<T>(path)
    }
}

const password = 'mot-de-passe-bank-sync-e2e'

const register = async (label: string): Promise<ApiClient> => {
    const client = new ApiClient()
    const email = `bank-sync-${label}-${Date.now()}-${randomUUID()}@example.com`
    const result = await client.post('/api/auth/register', {
        name: `Sync ${label}`,
        email,
        password
    })
    expect(result.status).toBe(200)
    client.email = email
    return client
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

    const state = bankServer.lastState()
    const callback = await client.request(callbackPath({ code: 'code-e2e', state }), {
        redirect: 'manual'
    })

    expect(callback.status).toBe(302)
    expect(callback.headers.get('location')).toBe('/bank-sync?step=mapping')
}

type SyncBody = {
    success?: boolean
    status?: string
    reason?: string
    transactionsImported?: number
    accountsSynced?: number
    runId?: string
    accounts?: Array<{ bankAccountId: string, status: string, errorCode: string | null }>
}

type MappingAccount = {
    id: string
    name: string | null
    ibanMask: string | null
    currency: string | null
    lastBalance: number | null
}

describe('E2E connexion bancaire — synchronisation', () => {
    beforeAll(async () => {
        await resetDb()
    })

    afterAll(async () => {
        await bankServer.close()
    })

    it('refuse une synchronisation non authentifiée', async () => {
        const anonymous = new ApiClient()
        const result = await anonymous.post('/api/bank/enablebanking/sync', {})

        expect(result.status).toBe(401)
    })

    it('synchronise les comptes puis re-synchronise sans doublon', async () => {
        const client = await register('parcours')
        await connectBank(client)

        const first = await client.post<SyncBody>('/api/bank/enablebanking/sync', {})
        expect(first.status).toBe(200)
        expect(first.body.success).toBe(true)
        expect(first.body.status).toBe('success')
        expect(first.body.accountsSynced).toBe(3)
        expect(first.body.transactionsImported).toBe(96)

        const second = await client.post<SyncBody>('/api/bank/enablebanking/sync', {})
        expect(second.status).toBe(200)
        expect(second.body.transactionsImported).toBe(0)

        const auto = await client.post<SyncBody>('/api/bank/enablebanking/sync', { mode: 'auto' })
        expect(auto.status).toBe(200)
        expect(auto.body.status).toBe('skipped')
        expect(auto.body.reason).toBe('interval')

        const runs = await client.get<{ runs: Array<{ status: string, trigger: string }> }>(
            '/api/bank/enablebanking/sync/runs'
        )
        expect(runs.status).toBe(200)
        expect(runs.body.runs).toHaveLength(2)
        expect(runs.body.runs.every((run) => run.status === 'success')).toBe(true)
        expect(runs.body.runs.every((run) => run.trigger === 'manual')).toBe(true)

        const status = await client.get<{ lastSyncAt: string | null }>('/api/bank/enablebanking/status')
        expect(status.body.lastSyncAt).toBeTruthy()
    })

    it('liste les banques, masque les IBAN et annule un lot ciblé', async () => {
        const client = await register('mapping')
        await connectBank(client)

        const banks = await client.get<{ aspsps: Array<{ name: string }> }>(
            '/api/bank/enablebanking/aspsps?country=FR'
        )
        expect(banks.status).toBe(200)
        expect(banks.body.aspsps.map((bank) => bank.name)).toContain('Mock ASPSP')

        const accounts = await client.get<{ accounts: MappingAccount[] }>(
            '/api/bank/enablebanking/accounts'
        )
        expect(accounts.status).toBe(200)
        expect(accounts.body.accounts).toHaveLength(3)
        expect(accounts.body.accounts.every((account) => Boolean(account.ibanMask))).toBe(true)
        expect(JSON.stringify(accounts.body)).not.toContain('FI0000000000000001')

        const ids = accounts.body.accounts.map((account) => account.id)
        const run = await client.post<SyncBody>('/api/bank/enablebanking/sync', {
            bankAccountIds: ids,
            mapping: ids.map((id) => ({ bankAccountId: id, airgapAccountId: null })),
            historyDays: 30
        })

        expect(run.status).toBe(200)
        expect(run.body.success).toBe(true)
        expect(run.body.status).toBe('success')
        expect(run.body.runId).toBeTruthy()
        expect(run.body.transactionsImported).toBeGreaterThan(0)

        const rollback = await client.json<{ deletedTransactions: number, status: string }>(
            `/api/bank/enablebanking/sync/runs/${run.body.runId}`,
            { method: 'DELETE' }
        )

        expect(rollback.status).toBe(200)
        expect(rollback.body.status).toBe('cancelled')
        expect(rollback.body.deletedTransactions).toBe(run.body.transactionsImported)

        const runs = await client.get<{ runs: Array<{ id: string, status: string }> }>(
            '/api/bank/enablebanking/sync/runs'
        )
        expect(runs.body.runs.find((entry) => entry.id === run.body.runId)?.status).toBe('cancelled')

        const other = await register('intrus')
        await connectBank(other)
        const forbidden = await other.json(
            `/api/bank/enablebanking/sync/runs/${run.body.runId}`,
            { method: 'DELETE' }
        )
        expect(forbidden.status).toBe(404)

        const otherRuns = await other.get<{ runs: Array<{ id: string }> }>(
            '/api/bank/enablebanking/sync/runs'
        )
        expect(otherRuns.status).toBe(200)
        expect(otherRuns.body.runs.some((entry) => entry.id === run.body.runId)).toBe(false)

        const otherAccounts = await other.get<{ accounts: MappingAccount[] }>(
            '/api/bank/enablebanking/accounts'
        )
        expect(otherAccounts.status).toBe(200)
        expect(otherAccounts.body.accounts.some((account) => ids.includes(account.id))).toBe(false)

        // Les identifiants d'Alice ne donnent accès à rien chez Bob.
        const crossSync = await other.post<{ data?: { code?: string } }>(
            '/api/bank/enablebanking/sync',
            { bankAccountIds: ids, historyDays: 30 }
        )
        expect(crossSync.status).toBe(404)
        expect(crossSync.body.data?.code).toBe('BANK_ACCOUNT_NOT_FOUND')

        const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.email, client.email))
        expect(owner).toBeDefined()

        const events = await db.select().from(bankEvents).where(eq(bankEvents.userId, owner!.id))
        expect(events.some((event) => event.event === 'credentials_saved' && event.outcome === 'success')).toBe(true)
        expect(events.some((event) => event.event === 'callback_completed' && event.outcome === 'success')).toBe(true)
        expect(events.some((event) => event.event === 'mapping_viewed' && event.outcome === 'success')).toBe(true)
        expect(events.some((event) => event.event === 'sync_completed' && event.outcome === 'success')).toBe(true)

        const serialized = JSON.stringify(events)
        expect(serialized).not.toContain(client.email)
        expect(serialized).not.toContain('PRIVATE KEY')
        expect(serialized).not.toContain('FI0000000000000001')
    })
})
