import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { resetDb } from '../helpers/db'

// Le service IA est simulé : on teste le rate-limit et le batch, pas le modèle.
const aiServer = createServer((request, response) => {
  let body = ''
  request.on('data', (chunk) => {
    body += chunk
  })
  request.on('end', () => {
    const payload = body ? JSON.parse(body) : {}
    const libelle = String(payload.libelle || '').toUpperCase()
    const categorie = libelle.includes('AMAZON')
      ? 'Loisirs & Achats'
      : libelle.includes('CARREFOUR')
        ? 'Alimentation & Quotidien'
        : 'Transports'

    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ categorie, score_confiance: 90 }))
  })
})

await new Promise<void>((resolve) => aiServer.listen(0, '127.0.0.1', resolve))
const aiPort = (aiServer.address() as AddressInfo).port

process.env.AI_ENABLED = 'true'
process.env.NUXT_AI_ENABLED = 'true'
process.env.AIRGAP_AI_PREDICT_URL = `http://127.0.0.1:${aiPort}/predire`
process.env.NUXT_AI_PREDICT_MAX_ATTEMPTS = '2'
process.env.NUXT_AI_PREDICT_LOCKOUT_MINUTES = '1'
process.env.NUXT_OAUTH_GOOGLE_CLIENT_ID = ''
process.env.NUXT_OAUTH_GOOGLE_CLIENT_SECRET = ''
process.env.NUXT_OAUTH_GITHUB_CLIENT_ID = ''
process.env.NUXT_OAUTH_GITHUB_CLIENT_SECRET = ''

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

      if (!value || /max-age=0/i.test(part)) this.cookies.delete(name)
      else this.cookies.set(name, value)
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

  async json<T = JsonObject>(path: string, options: RequestInit = {}): Promise<{ status: number; headers: Headers; body: T }> {
    const response = await this.request(path, options)
    return { status: response.status, headers: response.headers, body: await readJson<T>(response) }
  }

  post<T = JsonObject>(path: string, body: unknown): Promise<{ status: number; headers: Headers; body: T }> {
    return this.json<T>(path, { method: 'POST', body: JSON.stringify(body) })
  }
}

const client = new ApiClient()
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`

describe('IA : catégorisation en masse et rate-limit', () => {
  beforeAll(async () => {
    await resetDb()

    const registration = await client.post('/api/auth/register', {
      name: 'IA E2E',
      email: `ia-${suffix}@example.com`,
      password: 'mot-de-passe-e2e',
    })
    expect(registration.status).toBe(200)
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      aiServer.close((error) => (error ? reject(error) : resolve()))
    })
  })

  it('classe un lot de 200 transactions avec un seul appel HTTP', async () => {
    const transactions = Array.from({ length: 200 }, (_, index) => ({
      id: randomUUID(),
      description: `CARREFOUR ${index}`,
      amount: -10 - index,
      typeTransaction: 'depense',
    }))

    const response = await client.post<{ aiEnabled: boolean; transactions: Array<{ id: string; selectedCategoryId: string | null }> }>(
      '/api/transactions/classify',
      { transactions },
    )

    expect(response.status).toBe(200)
    expect(response.body.aiEnabled).toBe(true)
    expect(response.body.transactions).toHaveLength(200)
    expect(response.body.transactions.every(entry => Boolean(entry.selectedCategoryId))).toBe(true)
    expect(response.body.transactions.map(entry => entry.id)).toEqual(transactions.map(entry => entry.id))
  })

  it('renvoie 429 avec Retry-After après le quota de prédiction unitaire', async () => {
    const first = await client.post('/api/transactions/predict', { libelle: 'CARREFOUR MARKET', montant: -42.5 })
    expect(first.status).toBe(200)

    const second = await client.post<{ message?: string }>('/api/transactions/predict', { libelle: 'CARREFOUR MARKET', montant: -42.5 })
    expect(second.status).toBe(429)
    expect(second.headers.get('retry-after')).toBe('60')
    expect(second.body.message).toContain('Trop de prédictions')
  })
})
