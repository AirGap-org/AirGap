import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { bankEvents, users } from '~~/drizzle/schema'
import { resetDb } from '../helpers/db'

/**
 * Le flag serveur est activé au runtime alors que la valeur publique buildée
 * est restée à `false` (cas d'une image livrée avec la fonctionnalité
 * désactivée). L'UI doit suivre `NUXT_BANK_SYNC_ENABLED`, pas le build.
 */
await setup({
    server: true,
    env: {
        NUXT_BANK_SYNC_ENABLED: 'true',
        NUXT_PUBLIC_BANK_SYNC_ENABLED: 'false'
    }
})

type JsonObject = Record<string, unknown>

class ApiClient {
    private cookies = new Map<string, string>()
    email = ''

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

    get cookieHeader(): string {
        return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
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
        const text = await response.text()

        return {
            status: response.status,
            body: (text ? JSON.parse(text) : null) as T
        }
    }

    post<T = JsonObject>(path: string, body: unknown): Promise<{ status: number, body: T }> {
        return this.json<T>(path, { method: 'POST', body: JSON.stringify(body) })
    }
}

describe('E2E connexion bancaire — flag runtime activé', () => {
    beforeAll(async () => {
        await resetDb()
    })

    it('expose l’API et l’UI malgré une valeur publique buildée à false', async () => {
        const client = new ApiClient()
        const email = `bank-runtime-${Date.now()}-${randomUUID()}@example.com`
        const register = await client.post('/api/auth/register', {
            name: 'Bank Runtime',
            email,
            password: 'mot-de-passe-bank-runtime'
        })
        expect(register.status).toBe(200)
        client.email = email

        const status = await client.json<{ enabled: boolean }>('/api/bank/enablebanking/status')
        expect(status.status).toBe(200)
        expect(status.body.enabled).toBe(true)

        const settings = await client.request('/settings')
        expect(settings.status).toBe(200)
        expect(await settings.text()).toContain('id="connexion-bancaire"')

        const page = await client.request('/bank-sync')
        expect(page.status).toBe(200)
        const html = await page.text()
        expect(html).not.toContain('Connexion bancaire indisponible')
        expect(html).toContain('Créer un compte Enable Banking')

        const guide = await client.request('/bank-guide')
        expect(guide.status).toBe(200)
        const guideHtml = await guide.text()
        expect(guideHtml).toContain('Guide de connexion bancaire')
        expect(guideHtml).toContain('Erreurs fréquentes')
        expect(guideHtml).not.toContain('Connexion bancaire indisponible')

        const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.email, client.email))
        expect(owner).toBeDefined()

        const events = await db.select().from(bankEvents).where(eq(bankEvents.userId, owner!.id))
        expect(events.some((event) => event.event === 'wizard_opened' && event.step === 'account')).toBe(true)
    })
})
