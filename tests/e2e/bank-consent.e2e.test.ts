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

const password = 'mot-de-passe-bank-consent-e2e'

const register = async (label: string): Promise<ApiClient> => {
    const client = new ApiClient()
    const result = await client.post('/api/auth/register', {
        name: `Consent ${label}`,
        email: `bank-consent-${label}-${Date.now()}-${randomUUID()}@example.com`,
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

type ErrorBody = {
    statusCode?: number
    message?: string
    data?: { code?: string, action?: string }
}

const callbackPath = (query: Record<string, string>): string =>
    `/api/bank/enablebanking/callback?${new URLSearchParams(query).toString()}`

describe('E2E connexion bancaire — consentement', () => {
    beforeAll(async () => {
        await resetDb()
    })

    afterAll(async () => {
        await bankServer.close()
    })

    it('refuse les requêtes non authentifiées', async () => {
        const client = new ApiClient()
        const connect = await client.post('/api/bank/enablebanking/connect', {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        })

        expect(connect.status).toBe(401)

        const callback = await client.request(callbackPath({ state: 'a'.repeat(64) }), {
            redirect: 'manual'
        })

        expect(callback.status).toBe(302)
        expect(callback.headers.get('location')).toBe('/login?error=session')
    })

    it('valide la banque et le pays', async () => {
        const client = await register('validation')

        const invalid = await client.post('/api/bank/enablebanking/connect', {
            aspspName: '',
            aspspCountry: 'France'
        })

        expect(invalid.status).toBe(400)
        expect((invalid.body as ErrorBody).data?.code).toBe('BANK_INVALID_INPUT')
        expect((invalid.body as ErrorBody).data?.action).toContain('champ')
    })

    it('enchaîne vérification, /connect, callback et arrivée sur le mapping', async () => {
        const alice = await register('parcours')

        const credentials = await alice.post('/api/bank/enablebanking/credentials', credentialsBody())
        expect(credentials.status).toBe(200)

        const verify = await alice.post('/api/bank/enablebanking/verify', {})
        expect(verify.status).toBe(200)
        expect(verify.body.ok).toBe(true)

        const connect = await alice.post('/api/bank/enablebanking/connect', {
            aspspName: 'Mock ASPSP',
            aspspCountry: 'FR'
        })

        expect(connect.status).toBe(200)
        expect(String(connect.body.url)).toContain('https://tilisy-sandbox.enablebanking.com/ais/start')
        expect(connect.body.expiresAt).toBeTruthy()
        expect(JSON.stringify(connect.body)).not.toContain('state')

        const state = bankServer.lastState()
        expect(state).toMatch(/^[0-9a-f]{64}$/)

        const authCall = [...bankServer.calls].reverse().find((call) => call.path === '/auth')
        expect(authCall?.headers['psu-ip-address']).toBeTruthy()

        const callback = await alice.request(callbackPath({
            code: 'code-e2e',
            state
        }), { redirect: 'manual' })

        expect(callback.status).toBe(302)
        expect(callback.headers.get('location')).toBe('/bank-sync?step=mapping')
        expect(callback.headers.get('cache-control')).toContain('no-store')

        const status = await alice.get('/api/bank/enablebanking/status')
        expect(status.body).toMatchObject({
            configured: true,
            accountsCount: 3
        })
        expect(typeof status.body.consentValidUntil).toBe('string')

        const sessionCall = [...bankServer.calls].reverse().find((call) => call.path === '/sessions')
        expect(sessionCall?.body).toEqual({ code: 'code-e2e' })
        expect(sessionCall?.headers['psu-ip-address']).toBeTruthy()

        // Replay : le state est à usage unique.
        const replay = await alice.request(callbackPath({
            code: 'code-e2e',
            state
        }), { redirect: 'manual' })

        expect(replay.status).toBe(302)
        expect(replay.headers.get('location'))
            .toBe('/bank-sync?step=bank&bankError=BANK_CONSENT_INVALID_STATE')

        const afterReplay = await alice.get('/api/bank/enablebanking/status')
        expect(afterReplay.body.accountsCount).toBe(3)
    })

    it('rejette un state invalide sans open redirect', async () => {
        const bob = await register('state')

        const response = await bob.request(callbackPath({
            state: 'invalide',
            code: 'code-test',
            redirect: 'https://evil.example/phishing'
        }), { redirect: 'manual' })

        expect(response.status).toBe(302)

        const location = response.headers.get('location') ?? ''
        expect(location).toBe('/bank-sync?step=bank&bankError=BANK_CONSENT_INVALID_STATE')
        expect(location).not.toContain('evil.example')
        expect(location).not.toContain('code-test')
        expect(location).not.toContain('invalide')
    })
})
