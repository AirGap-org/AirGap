import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { randomUUID } from 'node:crypto'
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

    get<T = JsonObject>(path: string): Promise<{ status: number, body: T }> {
        return this.json<T>(path)
    }
}

const password = 'mot-de-passe-bank-sync-e2e'

const register = async (label: string): Promise<ApiClient> => {
    const client = new ApiClient()
    const result = await client.post('/api/auth/register', {
        name: `Sync ${label}`,
        email: `bank-sync-${label}-${Date.now()}-${randomUUID()}@example.com`,
        password
    })
    expect(result.status).toBe(200)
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
})
