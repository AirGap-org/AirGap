import { readFileSync } from 'node:fs'
import crypto, { randomUUID } from 'node:crypto'
import type { EnableBankingFetch } from '#server/utils/enableBanking'

export type EnableBankingFixtureName =
    | 'application.json'
    | 'aspsps-fr.json'
    | 'auth.json'
    | 'session.json'
    | 'session-get.json'
    | 'account-details.json'
    | 'balances.json'
    | 'balances-empty.json'
    | 'transactions.json'
    | 'transactions-empty.json'
    | 'error-401.json'
    | 'error-403.json'
    | 'error-429.json'
    | 'error-access-denied.json'
    | 'error-invalid-request.json'
    | 'error-bank-server.json'
    | 'error-redirect-not-allowed.json'

const FIXTURES_URL = new URL('../fixtures/enableBanking/', import.meta.url)

export const loadEnableBankingFixture = <T = unknown>(name: string): T => {
    const content = readFileSync(new URL(name, FIXTURES_URL), 'utf8')

    return JSON.parse(content) as T
}

/**
 * Clé RSA de test, générée en mémoire une seule fois par exécution.
 *
 * Aucune clé réelle n'est commitée : cette paire ne sert qu'à signer des JWT
 * locaux et n'est jamais acceptée par Enable Banking.
 */
const testKeyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })

export const TEST_PRIVATE_KEY_PEM = testKeyPair.privateKey
    .export({ type: 'pkcs8', format: 'pem' })
    .toString()

export const TEST_PUBLIC_KEY_PEM = testKeyPair.publicKey
    .export({ type: 'spki', format: 'pem' })
    .toString()

export const createAppId = (): string => randomUUID()

export const jsonResponse = (
    body: unknown,
    status = 200,
    headers: Record<string, string> = {}
): Response => new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers }
})

export type EnableBankingRouteResponse = {
    status?: number
    body?: unknown
    headers?: Record<string, string>
}

export type EnableBankingRecordedCall = {
    url: string
    method: string
    headers: Record<string, string>
    body: unknown
}

export type EnableBankingFetchMock = EnableBankingFetch & {
    calls: EnableBankingRecordedCall[]
}

const toHeaderRecord = (headers: HeadersInit | undefined): Record<string, string> => {
    const record: Record<string, string> = {}

    new Headers(headers).forEach((value, name) => {
        record[name.toLowerCase()] = value
    })

    return record
}

const parseBody = (body: BodyInit | null | undefined): unknown => {
    if (typeof body !== 'string') return body ?? undefined

    try {
        return JSON.parse(body)
    } catch {
        return body
    }
}

/**
 * Mock `fetch` d'Enable Banking : associe un chemin (`/application`,
 * `/aspsps`, …) à une réponse, sans aucun accès réseau. Les appels sont
 * enregistrés pour vérifier payloads et en-têtes PSU.
 */
export const createEnableBankingFetchMock = (
    routes: Record<string, EnableBankingRouteResponse | ((url: string, init?: RequestInit) => EnableBankingRouteResponse)>
): EnableBankingFetchMock => {
    const calls: EnableBankingRecordedCall[] = []

    const mock: EnableBankingFetch = async (url, init) => {
        const path = new URL(url).pathname
        const route = routes[path]

        calls.push({
            url: url.toString(),
            method: init?.method ?? 'GET',
            headers: toHeaderRecord(init?.headers),
            body: parseBody(init?.body)
        })

        if (!route) {
            return jsonResponse({ error: 'NOT_FOUND', message: `Route mock absente : ${path}` }, 404)
        }

        const response = typeof route === 'function' ? route(url, init) : route

        return jsonResponse(response.body, response.status ?? 200, response.headers)
    }

    return Object.assign(mock, { calls })
}

export const createApplicationFixture = (overrides: Record<string, unknown> = {}) => ({
    ...loadEnableBankingFixture<Record<string, unknown>>('application.json'),
    ...overrides
})
