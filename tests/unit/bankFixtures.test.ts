import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const FIXTURES_URL = new URL('../fixtures/enableBanking/', import.meta.url)
const fixturesDir = fileURLToPath(FIXTURES_URL)

const fixtureFiles = readdirSync(fixturesDir)
    .filter((name) => name.endsWith('.json'))
    .sort()

const readFixture = (name: string): string => readFileSync(new URL(name, FIXTURES_URL), 'utf8')

describe('fixtures Enable Banking assainies', () => {
    it('contient au moins une fixture par scénario critique', () => {
        expect(fixtureFiles).toEqual(expect.arrayContaining([
            'application.json',
            'aspsps-fr.json',
            'auth.json',
            'session.json',
            'session-get.json',
            'balances.json',
            'transactions.json',
            'error-401.json',
            'error-403.json',
            'error-429.json'
        ]))
    })

    it('ne contient aucune clé privée ni aucun JWT', () => {
        for (const name of fixtureFiles) {
            const raw = readFixture(name)

            expect(raw, name).not.toMatch(/BEGIN [A-Z ]*PRIVATE KEY/)
            expect(raw, name).not.toMatch(/BEGIN CERTIFICATE/)
            expect(raw, name).not.toMatch(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/)
        }
    })

    it('ne contient que des IBAN fictifs', () => {
        const allowedIbans = new Set([
            'FI0000000000000001',
            'FI0000000000000002',
            'FI0000000000000003'
        ])

        for (const name of fixtureFiles) {
            const ibans = readFixture(name).match(/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g) ?? []

            for (const iban of ibans) {
                expect(allowedIbans.has(iban), `${name} contient un IBAN non fictif : ${iban}`).toBe(true)
            }
        }
    })

    it('ne contient aucune adresse email réelle', () => {
        for (const name of fixtureFiles) {
            const raw = readFixture(name)

            expect(raw, name).not.toMatch(/@(gmail|outlook|hotmail|yahoo|free|orange|protonmail)\.[a-z]+/i)
        }
    })
})
