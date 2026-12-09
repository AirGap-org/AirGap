import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
    createAppId,
    createEnableBankingFetchMock,
    loadEnableBankingFixture,
    TEST_PRIVATE_KEY_PEM
} from '../helpers/enableBanking'
import { parseEnableBankingPrivateKey } from '#server/utils/enableBanking'

describe('harness Enable Banking', () => {
    it('charge les fixtures sans appel réseau', () => {
        const aspsps = loadEnableBankingFixture<{ aspsps: unknown[] }>('aspsps-fr.json')

        expect(Array.isArray(aspsps.aspsps)).toBe(true)
        expect(aspsps.aspsps.length).toBeGreaterThan(0)
    })

    it('enregistre les appels et retourne 404 pour une route non mockée', async () => {
        const mock = createEnableBankingFetchMock({
            '/application': { body: { app_id: 'test' } }
        })

        const response = await mock('https://api.enablebanking.test/application', {
            method: 'GET',
            headers: { Authorization: 'Bearer test' }
        })

        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ app_id: 'test' })
        expect(mock.calls).toHaveLength(1)
        expect(mock.calls[0]).toMatchObject({
            method: 'GET',
            url: 'https://api.enablebanking.test/application'
        })

        const missing = await mock('https://api.enablebanking.test/inconnu')
        expect(missing.status).toBe(404)
    })

    it('génère un App ID UUID et une clé RSA éphémère', () => {
        expect(createAppId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)

        const details = parseEnableBankingPrivateKey(TEST_PRIVATE_KEY_PEM)
        expect(details.modulusLength).toBe(2048)
        expect(details.keyFingerprint).toMatch(/^[0-9a-f]{64}$/)
    })

    it('ne commit aucune clé privée dans les fixtures', () => {
        const fixturesUrl = new URL('../fixtures/enableBanking/', import.meta.url)

        for (const name of readdirSync(fileURLToPath(fixturesUrl)).filter((file) => file.endsWith('.json'))) {
            const raw = readFileSync(new URL(name, fixturesUrl), 'utf8')

            expect(raw, name).not.toContain(TEST_PRIVATE_KEY_PEM)
            expect(raw, name).not.toMatch(/BEGIN [A-Z ]*PRIVATE KEY/)
        }
    })
})
