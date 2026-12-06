import { beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { generateTOTP } from '@oslojs/otp'
import { decodeBase32 } from '@oslojs/encoding'
import { resetDb } from '../helpers/db'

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

    setCookieHeader(header: string): void {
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

    async json<T = JsonObject>(path: string, options: RequestInit = {}): Promise<{ status: number; body: T }> {
        const response = await this.request(path, options)
        return { status: response.status, body: await readJson<T>(response) }
    }

    post<T = JsonObject>(path: string, body: unknown): Promise<{ status: number; body: T }> {
        return this.json<T>(path, { method: 'POST', body: JSON.stringify(body) })
    }
}

const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
const email = `securite-${suffix}@example.com`
const password = 'mot-de-passe-e2e'

const client = new ApiClient()

describe('E2E compte et sécurité', () => {
    beforeAll(async () => {
        await resetDb()
    })

    it('inscription et export des données', async () => {
        const registration = await client.post('/api/auth/register', {
            name: 'Sécurité E2E',
            email,
            password,
        })
        expect(registration.status).toBe(200)

        const exportResponse = await client.request('/api/user/export', {
            method: 'POST',
            body: JSON.stringify({ password }),
        })
        expect(exportResponse.status).toBe(200)
        expect(exportResponse.headers.get('content-type')).toContain('application/json')
        expect(exportResponse.headers.get('content-disposition')).toContain('airgap-export-')

        const exported = await readJson<{
            user: { email: string; password?: string }
            accounts: unknown[]
            transactions: unknown[]
        }>(exportResponse)
        expect(exported.user.email).toBe(email)
        expect(exported.user.password).toBeUndefined()
        expect(exported.accounts).toHaveLength(1)

        expect((await client.post('/api/user/export', {})).status).toBe(400)
    })

    it('active la 2FA, génère des codes de secours et se connecte avec un code', async () => {
        const setupResponse = await client.post<{
            secret: string
            qrCode: string
            otpauthUrl: string
        }>('/api/auth/2fa/setup', {})
        expect(setupResponse.status).toBe(200)
        expect(setupResponse.body.qrCode.startsWith('data:image/png;base64,')).toBe(true)
        expect(setupResponse.body.otpauthUrl.startsWith('otpauth://totp/')).toBe(true)

        // Le secret est enregistré, mais la 2FA n'est pas encore active.
        const pendingStatus = await client.json<{ enabled: boolean; hasSecret: boolean }>('/api/auth/2fa/status')
        expect(pendingStatus.status).toBe(200)
        expect(pendingStatus.body).toMatchObject({ enabled: false, hasSecret: true })

        const code = generateTOTP(decodeBase32(setupResponse.body.secret), 30, 6)
        const enable = await client.post<{ recoveryCodes: string[] }>('/api/auth/2fa/enable', { code })
        expect(enable.status).toBe(200)
        expect(enable.body.recoveryCodes).toHaveLength(10)

        const enabledStatus = await client.json<{
            enabled: boolean
            hasSecret: boolean
            remainingRecoveryCodes: number
        }>('/api/auth/2fa/status')
        expect(enabledStatus.status).toBe(200)
        expect(enabledStatus.body).toEqual({
            enabled: true,
            hasSecret: true,
            remainingRecoveryCodes: 10
        })

        const secondClient = new ApiClient()
        const login = await secondClient.post<{ requiresTwoFactor?: boolean }>('/api/auth/login', {
            email,
            password,
        })
        expect(login.status).toBe(200)
        expect(login.body.requiresTwoFactor).toBe(true)

        const verify = await secondClient.post<{ usedRecoveryCode: boolean }>('/api/auth/2fa/verify', {
            recoveryCode: enable.body.recoveryCodes[0],
        })
        expect(verify.status).toBe(200)
        expect(verify.body.usedRecoveryCode).toBe(true)

        expect((await secondClient.json('/api/dashboard')).status).toBe(200)

        // Désactivation avec un code de secours (pas seulement un TOTP).
        const disable = await client.post('/api/auth/2fa/disable', {
            recoveryCode: enable.body.recoveryCodes[1]
        })
        expect(disable.status).toBe(200)

        const disabledStatus = await client.json<{
            enabled: boolean
            hasSecret: boolean
            remainingRecoveryCodes: number
        }>('/api/auth/2fa/status')
        expect(disabledStatus.body).toEqual({
            enabled: false,
            hasSecret: false,
            remainingRecoveryCodes: 0
        })

        // Sans 2FA, la création d'un compte bancaire reste possible.
        const account = await client.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Compte sans 2FA ${suffix}`,
            accountType: 'courant',
            openingBalance: 0
        })
        expect(account.status).toBe(200)
    })
})
