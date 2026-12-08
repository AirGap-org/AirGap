import { beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { randomUUID } from 'node:crypto'
import { resetDb } from '../helpers/db'
import { TEST_PRIVATE_KEY_PEM } from '../helpers/enableBanking'

await setup({ server: true })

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

const password = 'mot-de-passe-bank-e2e'

const register = async (label: string): Promise<ApiClient> => {
    const client = new ApiClient()
    const result = await client.post('/api/auth/register', {
        name: `Bank ${label}`,
        email: `bank-${label}-${Date.now()}-${randomUUID()}@example.com`,
        password
    })
    expect(result.status).toBe(200)
    return client
}

const credentialsBody = (overrides: Record<string, unknown> = {}) => ({
    appId: randomUUID(),
    environment: 'SANDBOX',
    mode: 'assisted',
    ...overrides
})

type ErrorBody = {
    statusCode?: number
    message?: string
    data?: { code?: string, action?: string }
}

describe('E2E connexion bancaire — credentials', () => {
    beforeAll(async () => {
        await resetDb()
    })

    it('refuse les requêtes non authentifiées', async () => {
        const response = await new ApiClient().post('/api/bank/enablebanking/credentials', credentialsBody())

        expect(response.status).toBe(401)
    })

    it('enregistre une application en mode assisté et expose le statut', async () => {
        const alice = await register('alice')

        const created = await alice.post('/api/bank/enablebanking/credentials', credentialsBody())
        expect(created.status).toBe(200)
        expect(created.body.connection).toMatchObject({
            environment: 'SANDBOX',
            status: 'pending',
            redirectUrl: 'http://localhost:3000/api/bank/enablebanking/callback'
        })
        expect(String(created.body.certificatePem)).toContain('BEGIN CERTIFICATE')
        expect(JSON.stringify(created.body)).not.toContain('PRIVATE KEY')
        expect(JSON.stringify(created.body)).not.toContain('encryptedPrivateKey')

        const status = await alice.get('/api/bank/enablebanking/status')
        expect(status.status).toBe(200)
        expect(status.body).toMatchObject({ enabled: true, configured: true, accountsCount: 0 })
        expect(JSON.stringify(status.body)).not.toContain('PRIVATE KEY')
        expect(JSON.stringify(status.body)).not.toContain('encryptedPrivateKey')
    })

    it('isole les connexions entre utilisateurs', async () => {
        const bob = await register('bob')

        const status = await bob.get('/api/bank/enablebanking/status')
        expect(status.status).toBe(200)
        expect(status.body.configured).toBe(false)

        const verify = await bob.post('/api/bank/enablebanking/verify', {})
        expect(verify.status).toBe(400)
        expect((verify.body as ErrorBody).data?.code).toBe('BANK_NOT_CONFIGURED')
    })

    it('valide le corps de la requête (App ID et PEM)', async () => {
        const client = await register('zod')

        const invalidAppId = await client.post('/api/bank/enablebanking/credentials', credentialsBody({ appId: 'pas-un-uuid' }))
        expect(invalidAppId.status).toBe(400)
        expect((invalidAppId.body as ErrorBody).data?.code).toBe('BANK_INVALID_INPUT')

        const missingKey = await client.post('/api/bank/enablebanking/credentials', credentialsBody({
            mode: 'expert'
        }))
        expect(missingKey.status).toBe(400)

        const badFormat = await client.post('/api/bank/enablebanking/credentials', credentialsBody({
            mode: 'expert',
            privateKeyPem: '-----BEGIN PRIVATE KEY-----\npas-une-cle\n-----END PRIVATE KEY-----'
        }))
        expect(badFormat.status).toBe(400)
        expect((badFormat.body as ErrorBody).data?.code).toBe('EB_KEY_INVALID')

        const oversizedKey = await client.post('/api/bank/enablebanking/credentials', credentialsBody({
            mode: 'expert',
            privateKeyPem: 'a'.repeat(33_000)
        }))
        expect(oversizedKey.status).toBe(400)

        const validExpert = await client.post('/api/bank/enablebanking/credentials', credentialsBody({
            mode: 'expert',
            privateKeyPem: TEST_PRIVATE_KEY_PEM
        }))
        expect(validExpert.status).toBe(200)
        expect(validExpert.body.certificatePem).toBeNull()
    })

    it('limite à 5 tentatives de configuration puis renvoie 429', async () => {
        const client = await register('rate-limit')
        const appId = randomUUID()
        const body = credentialsBody({ appId, mode: 'expert', privateKeyPem: TEST_PRIVATE_KEY_PEM })

        for (let attempt = 1; attempt <= 5; attempt += 1) {
            const response = await client.post('/api/bank/enablebanking/credentials', body)
            expect(response.status).toBe(200)
        }

        const blocked = await client.post('/api/bank/enablebanking/credentials', body)
        expect(blocked.status).toBe(429)
        expect((blocked.body as ErrorBody).data?.code).toBe('BANK_RATE_LIMITED')
    })
})
