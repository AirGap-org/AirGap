import crypto from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    ENABLE_BANKING_ERROR_MESSAGES,
    EnableBankingError,
    type EnableBankingErrorCode,
    type EnableBankingFetch,
    createEnableBankingClient
} from '#server/utils/enableBanking'
import { decodeProtectedHeader, jwtVerify } from 'jose'

const APP_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

const privateKeyPem = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
    .privateKey
    .export({ type: 'pkcs8', format: 'pem' })
    .toString()

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers }
    })

const createClient = (fetchImpl: EnableBankingFetch, options: {
    psu?: { ip?: string, userAgent?: string }
    retry?: { maxAttempts?: number, baseDelayMs?: number, sleep?: (ms: number) => Promise<void> }
    timeoutMs?: number
} = {}) => createEnableBankingClient({
    appId: APP_ID,
    privateKeyPem,
    fetchImpl,
    retry: { sleep: async () => {}, baseDelayMs: 10, ...options.retry },
    ...options
})

beforeEach(() => {
    vi.restoreAllMocks()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('createEnableBankingClient', () => {
    it('signe le JWT et transmet les en-têtes PSU', async () => {
        let captured: { url: string, init?: RequestInit } | undefined
        const fetchImpl: EnableBankingFetch = async (url, init) => {
            captured = { url, init }
            return jsonResponse({ name: 'AirGap' })
        }

        const client = createClient(fetchImpl, {
            psu: { ip: '203.0.113.10', userAgent: 'AirGap/1.0' }
        })
        const result = await client.get<{ name: string }>('/application')

        expect(result).toEqual({ name: 'AirGap' })
        expect(captured?.url).toBe('https://api.enablebanking.com/application')

        const headers = captured?.init?.headers as Record<string, string>
        expect(headers.Accept).toBe('application/json')
        expect(headers['Content-Type']).toBeUndefined()
        expect(headers['PSU-IP-Address']).toBe('203.0.113.10')
        expect(headers['PSU-User-Agent']).toBe('AirGap/1.0')
        expect(headers.Authorization?.startsWith('Bearer ')).toBe(true)

        const token = headers.Authorization!.slice('Bearer '.length)
        expect(decodeProtectedHeader(token).kid).toBe(APP_ID)
        await expect(jwtVerify(token, crypto.createPublicKey(privateKeyPem))).resolves.toBeTruthy()
    })

    it('construit la query string et ignore les valeurs vides', async () => {
        let capturedUrl = ''
        const client = createClient(async (url) => {
            capturedUrl = url
            return jsonResponse({ aspsps: [] })
        })

        await client.get('/aspsps', {
            country: 'FR',
            service: 'AIS',
            empty: undefined,
            nothing: null,
            page: 2
        })

        const url = new URL(capturedUrl)
        expect(url.pathname).toBe('/aspsps')
        expect(url.searchParams.get('country')).toBe('FR')
        expect(url.searchParams.get('service')).toBe('AIS')
        expect(url.searchParams.get('page')).toBe('2')
        expect(url.searchParams.has('empty')).toBe(false)
        expect(url.searchParams.has('nothing')).toBe(false)
    })

    it('envoie un corps JSON en POST et retourne undefined sur 204', async () => {
        let captured: RequestInit | undefined
        const client = createClient(async (_url, init) => {
            captured = init
            return new Response(null, { status: 204 })
        })

        const result = await client.post('/sessions', { code: 'abc' })

        expect(result).toBeUndefined()
        expect(captured?.method).toBe('POST')
        expect((captured?.headers as Record<string, string>)['Content-Type']).toBe('application/json')
        expect(captured?.body).toBe(JSON.stringify({ code: 'abc' }))
    })

    it('réessaie un GET sur 5xx puis réussit', async () => {
        let calls = 0
        const sleep = vi.fn(async () => {})
        const client = createClient(async () => {
            calls += 1
            return calls === 1 ? jsonResponse({ message: 'oops' }, 503) : jsonResponse({ ok: true })
        }, { retry: { sleep, baseDelayMs: 25 } })

        await expect(client.get('/aspsps')).resolves.toEqual({ ok: true })
        expect(calls).toBe(2)
        expect(sleep).toHaveBeenCalledWith(25)
    })

    it('respecte Retry-After et épuise les tentatives sur 429', async () => {
        let calls = 0
        const sleep = vi.fn(async () => {})
        const client = createClient(async () => {
            calls += 1
            return jsonResponse({ error: 'ASPSP_RATE_LIMIT_EXCEEDED' }, 429, { 'Retry-After': '2' })
        }, { retry: { maxAttempts: 3, sleep } })

        const error = await client.get('/aspsps').catch((caught: unknown) => caught)

        expect(calls).toBe(3)
        expect(sleep).toHaveBeenCalledTimes(2)
        expect(sleep).toHaveBeenCalledWith(2000)
        expect(error).toBeInstanceOf(EnableBankingError)
        expect((error as EnableBankingError).code).toBe('EB_RATE_LIMITED')
        expect((error as EnableBankingError).retryAfterSeconds).toBe(2)
    })

    it('ne réessaie jamais un POST', async () => {
        let calls = 0
        const client = createClient(async () => {
            calls += 1
            return jsonResponse({ message: 'erreur banque' }, 500)
        }, { retry: { maxAttempts: 3 } })

        const error = await client.post('/auth', {}).catch((caught: unknown) => caught)

        expect(calls).toBe(1)
        expect((error as EnableBankingError).code).toBe('EB_BANK_ERROR')
    })

    it('envoie un DELETE de session sans corps et accepte 204', async () => {
        let captured: { url: string, init?: RequestInit } | undefined
        const client = createClient(async (url, init) => {
            captured = { url, init }
            return new Response(null, { status: 204 })
        })

        const result = await client.delete('/sessions/session-123')

        expect(result).toBeUndefined()
        expect(captured?.url).toBe('https://api.enablebanking.com/sessions/session-123')
        expect(captured?.init?.method).toBe('DELETE')
        expect(captured?.init?.body).toBeUndefined()
    })

    it('ne réessaie jamais un DELETE', async () => {
        let calls = 0
        const client = createClient(async () => {
            calls += 1
            return jsonResponse({ message: 'erreur banque' }, 500)
        }, { retry: { maxAttempts: 3 } })

        const error = await client.delete('/sessions/session-123').catch((caught: unknown) => caught)

        expect(calls).toBe(1)
        expect((error as EnableBankingError).code).toBe('EB_BANK_ERROR')
    })

    it('mappe les erreurs HTTP et les codes métier', async () => {
        const cases: Array<{ status: number, body?: unknown, code: string }> = [
            { status: 401, code: 'EB_KEY_INVALID' },
            { status: 403, code: 'EB_APP_INACTIVE' },
            { status: 404, code: 'EB_BANK_ERROR' },
            { status: 500, code: 'EB_BANK_ERROR' },
            { status: 422, body: { error: 'REDIRECT_URI_NOT_ALLOWED' }, code: 'EB_REDIRECT_MISSING' },
            { status: 422, body: { error: 'NO_ACCOUNTS_ADDED' }, code: 'EB_NO_ACCOUNTS' },
            { status: 400, body: { error: 'EXPIRED_SESSION' }, code: 'EB_CONSENT_EXPIRED' },
            { status: 400, body: { error: 'INVALID_HOST' }, code: 'EB_ENV_MISMATCH' }
        ]

        for (const testCase of cases) {
            const client = createClient(async () => jsonResponse(testCase.body, testCase.status))
            const error = await client.get('/application').catch((caught: unknown) => caught)

            expect(error).toBeInstanceOf(EnableBankingError)
            expect((error as EnableBankingError).code).toBe(testCase.code)
            expect((error as EnableBankingError).message)
                .toBe(ENABLE_BANKING_ERROR_MESSAGES[testCase.code as EnableBankingErrorCode])
        }
    })

    it('convertit une erreur réseau en EB_NETWORK sans réessayer', async () => {
        let calls = 0
        const client = createClient(async () => {
            calls += 1
            throw new TypeError('fetch failed')
        })

        const error = await client.get('/application').catch((caught: unknown) => caught)

        expect(calls).toBe(1)
        expect((error as EnableBankingError).code).toBe('EB_NETWORK')
        expect((error as EnableBankingError).statusCode).toBe(504)
    })

    it('convertit un timeout en EB_NETWORK', async () => {
        const fetchImpl: EnableBankingFetch = (_url, init) => new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
                reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
            })
        })
        const client = createClient(fetchImpl, { timeoutMs: 10 })

        const error = await client.get('/application').catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(EnableBankingError)
        expect((error as EnableBankingError).code).toBe('EB_NETWORK')
    })

    it('signale un JSON invalide en EB_UNKNOWN', async () => {
        const client = createClient(async () => new Response('<html>bad gateway</html>', { status: 200 }))
        const error = await client.get('/application').catch((caught: unknown) => caught)

        expect((error as EnableBankingError).code).toBe('EB_UNKNOWN')
    })

    it('ne journalise jamais la clé privée ni le JWT', async () => {
        const spies = [
            vi.spyOn(console, 'log').mockImplementation(() => {}),
            vi.spyOn(console, 'info').mockImplementation(() => {}),
            vi.spyOn(console, 'warn').mockImplementation(() => {}),
            vi.spyOn(console, 'error').mockImplementation(() => {}),
            vi.spyOn(console, 'debug').mockImplementation(() => {})
        ]
        const client = createClient(async () => jsonResponse({ message: 'clé refusée' }, 401))

        await client.get('/application').catch(() => undefined)

        const logged = spies.flatMap((spy) => spy.mock.calls.flat().map(String)).join(' ')
        expect(logged).not.toContain('PRIVATE KEY')
        expect(logged).not.toContain('Bearer')
        expect(logged).not.toContain(privateKeyPem.slice(40, 80))
    })
})
