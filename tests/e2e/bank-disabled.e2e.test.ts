import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { bankEvents, users } from '~~/drizzle/schema'
import { resetDb } from '../helpers/db'

/**
 * Feature flag désactivé : aucune route bancaire ne doit être joignable et
 * l'interface ne doit exposer ni le wizard, ni la carte Paramètres.
 *
 * Le serveur Nuxt est démarré avec `NUXT_BANK_SYNC_ENABLED=false`, ce qui
 * reproduit une instance où la connexion bancaire n'est pas proposée.
 */
await setup({
    server: true,
    env: {
        NUXT_BANK_SYNC_ENABLED: 'false'
    }
})

type JsonObject = Record<string, unknown>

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
        const text = await response.text()

        return {
            status: response.status,
            body: (text ? JSON.parse(text) : null) as T
        }
    }

    post<T = JsonObject>(path: string, body: unknown): Promise<{ status: number, body: T }> {
        return this.json<T>(path, { method: 'POST', body: JSON.stringify(body) })
    }

    delete<T = JsonObject>(path: string): Promise<{ status: number, body: T }> {
        return this.json<T>(path, { method: 'DELETE' })
    }

    get<T = JsonObject>(path: string): Promise<{ status: number, body: T }> {
        return this.json<T>(path)
    }
}

const register = async (): Promise<ApiClient> => {
    const client = new ApiClient()
    const email = `bank-disabled-${Date.now()}-${randomUUID()}@example.com`
    const result = await client.post('/api/auth/register', {
        name: 'Bank Disabled',
        email,
        password: 'mot-de-passe-bank-disabled'
    })

    expect(result.status).toBe(200)
    client.email = email
    return client
}

const bankRoutes: Array<{ label: string, method: 'GET' | 'POST' | 'DELETE', path: string }> = [
    { label: 'statut', method: 'GET', path: '/api/bank/enablebanking/status' },
    { label: 'comptes', method: 'GET', path: '/api/bank/enablebanking/accounts' },
    { label: 'banques', method: 'GET', path: '/api/bank/enablebanking/aspsps?country=FR' },
    { label: 'credentials', method: 'POST', path: '/api/bank/enablebanking/credentials' },
    { label: 'vérification', method: 'POST', path: '/api/bank/enablebanking/verify' },
    { label: 'connexion', method: 'POST', path: '/api/bank/enablebanking/connect' },
    { label: 'reconnexion', method: 'POST', path: '/api/bank/enablebanking/reconnect' },
    { label: 'synchronisation', method: 'POST', path: '/api/bank/enablebanking/sync' },
    { label: 'historique', method: 'GET', path: '/api/bank/enablebanking/sync/runs' },
    { label: 'annulation de lot', method: 'DELETE', path: `/api/bank/enablebanking/sync/runs/${randomUUID()}` },
    { label: 'déliement de compte', method: 'DELETE', path: `/api/bank/enablebanking/accounts/${randomUUID()}` },
    { label: 'déconnexion', method: 'DELETE', path: '/api/bank/enablebanking/connection' }
]

describe('E2E connexion bancaire — feature flag désactivé', () => {
    beforeAll(async () => {
        await resetDb()
    })

    it('masque toutes les routes API derrière un 404', async () => {
        const client = await register()

        for (const route of bankRoutes) {
            const response = await client.json(route.path, {
                method: route.method,
                ...(route.method === 'POST' ? { body: '{}' } : {})
            })

            expect(response.status, `${route.label} (${route.method} ${route.path})`).toBe(404)
        }

        const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.email, client.email))
        expect(owner).toBeDefined()

        const events = await db.select().from(bankEvents).where(eq(bankEvents.userId, owner!.id))
        expect(events).toHaveLength(0)
    })

    it('masque aussi le callback PSD2, même sans session', async () => {
        const authenticated = await register()
        const query = `?code=code-test&state=${'a'.repeat(64)}`

        const withSession = await authenticated.request(`/api/bank/enablebanking/callback${query}`, {
            redirect: 'manual'
        })
        expect(withSession.status).toBe(404)

        const anonymous = await new ApiClient().request(`/api/bank/enablebanking/callback${query}`, {
            redirect: 'manual'
        })
        expect(anonymous.status).toBe(404)
    })

    it('affiche un état indisponible et retire la carte Paramètres', async () => {
        const client = await register()

        const page = await client.request('/bank-sync')
        expect(page.status).toBe(200)

        const html = await page.text()
        expect(html).toContain('Connexion bancaire indisponible')
        expect(html).not.toContain('Étape 1 sur')
        expect(html).not.toContain('Mode expert')

        const settings = await client.request('/settings')
        expect(settings.status).toBe(200)
        expect(await settings.text()).not.toContain('connexion-bancaire')

        const guide = await client.request('/bank-guide')
        expect(guide.status).toBe(200)
        const guideHtml = await guide.text()
        expect(guideHtml).toContain('Connexion bancaire indisponible')
        expect(guideHtml).not.toContain('Les deux connexions')
    })
})
