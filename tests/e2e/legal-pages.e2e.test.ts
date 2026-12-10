import { describe, expect, it } from 'vitest'
import { fetch, setup, url } from '@nuxt/test-utils/e2e'

await setup({ server: true })

const legalPages = [
    { path: '/mentions-legales', title: 'Mentions légales' },
    { path: '/confidentialite', title: 'Politique de confidentialité' },
    { path: '/cgu', title: 'Conditions générales' },
]

describe('pages légales publiques', () => {
    for (const page of legalPages) {
        it(`sert ${page.path} sans authentification, hors chrome applicatif`, async () => {
            const response = await fetch(url(page.path), { redirect: 'manual' })

            expect(response.status).toBe(200)
            const html = await response.text()
            expect(html).toContain(page.title)
            expect(html).toContain('Dernière mise à jour')
            expect(html).not.toContain('Aller au contenu')
            expect(html).not.toContain('Tableau de bord')
        })
    }

    it('expose les liens légaux depuis la page de connexion', async () => {
        const response = await fetch(url('/login'))
        expect(response.status).toBe(200)
        const html = await response.text()
        for (const page of legalPages) {
            expect(html).toContain(`href="${page.path}"`)
        }
    })
})
