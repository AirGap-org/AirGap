import { beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { resetDb } from '../helpers/db'

await setup({ server: true })

const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
const email = `redirect-${suffix}@example.com`
const password = 'mot-de-passe-e2e'

const readSessionCookie = (response: Response): string => {
    const setCookie = response.headers.get('set-cookie')
    if (!setCookie) return ''
    return setCookie.split(';')[0] ?? ''
}

const withCookie = (cookie: string, options: RequestInit = {}): RequestInit => {
    const headers = new Headers(options.headers)
    if (cookie) headers.set('cookie', cookie)
    return { ...options, headers }
}

const locationPath = (response: Response): string => {
    const location = response.headers.get('location') || '/'
    return new URL(location, 'http://localhost').pathname
}

describe('redirections d’authentification', () => {
    let sessionCookie = ''

    beforeAll(async () => {
        await resetDb()

        const response = await fetch(url('/api/auth/register'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: 'Redirect E2E', email, password }),
        })

        expect(response.status).toBe(200)
        sessionCookie = readSessionCookie(response)
        expect(sessionCookie).toContain('nuxt-auth-session=')
    })

    it('affiche la page de connexion sans session, sans la chrome de l’application', async () => {
        const response = await fetch(url('/login'))
        expect(response.status).toBe(200)
        const html = await response.text()
        expect(html).toContain('Se connecter')
        expect(html).not.toContain('Tableau de bord')
        expect(html).not.toContain('Aller au contenu')
    })

    it('redirige /login vers le dashboard avec une session valide', async () => {
        const response = await fetch(url('/login'), withCookie(sessionCookie, { redirect: 'manual' }))
        expect(response.status).toBe(302)
        expect(locationPath(response)).toBe('/')
    })

    it('redirige /register vers le dashboard avec une session valide', async () => {
        const response = await fetch(url('/register'), withCookie(sessionCookie, { redirect: 'manual' }))
        expect(response.status).toBe(302)
        expect(locationPath(response)).toBe('/')
    })

    it('redirige / vers /login sans session', async () => {
        const response = await fetch(url('/'), { redirect: 'manual' })
        expect(response.status).toBe(302)
        expect(locationPath(response)).toBe('/login')
    })

    it('laisse accéder au dashboard avec une session valide', async () => {
        const response = await fetch(url('/'), withCookie(sessionCookie))
        expect(response.status).toBe(200)
        const html = await response.text()
        expect(html).toContain('Tableau de bord')
    })
})
