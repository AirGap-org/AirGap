import { createServer, type IncomingMessage } from 'node:http'
import { loadEnableBankingFixture } from './enableBanking'
import { TEST_REDIRECT_URL } from './bank'

export type EnableBankingServerCall = {
    method: string
    path: string
    query: Record<string, string>
    headers: IncomingMessage['headers']
    body: unknown
}

export type EnableBankingTestServer = {
    url: string
    calls: EnableBankingServerCall[]
    /** State envoyé par AirGap au dernier POST /auth. */
    lastState: () => string
    close: () => Promise<void>
}

const readBody = async (request: IncomingMessage): Promise<unknown> => {
    const chunks: Buffer[] = []

    for await (const chunk of request) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }

    if (chunks.length === 0) return undefined

    const text = Buffer.concat(chunks).toString('utf8')

    try {
        return JSON.parse(text)
    } catch {
        return text
    }
}

/**
 * Faux serveur Enable Banking pour les tests E2E.
 *
 * Il évite tout appel réseau réel et capture le state transmis à POST /auth.
 */
export const startEnableBankingTestServer = async (): Promise<EnableBankingTestServer> => {
    const calls: EnableBankingServerCall[] = []

    const server = createServer(async (request, response) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1')
        const path = url.pathname
        const body = await readBody(request)

        calls.push({
            method: request.method ?? 'GET',
            path,
            query: Object.fromEntries(url.searchParams.entries()),
            headers: request.headers,
            body
        })

        response.setHeader('Content-Type', 'application/json')

        if (request.method === 'GET' && path === '/application') {
            const application = loadEnableBankingFixture<Record<string, unknown>>('application.json')
            response.end(JSON.stringify({
                ...application,
                redirect_urls: [TEST_REDIRECT_URL]
            }))
            return
        }

        if (request.method === 'GET' && path === '/aspsps') {
            response.end(JSON.stringify(loadEnableBankingFixture('aspsps-fr.json')))
            return
        }

        if (request.method === 'POST' && path === '/auth') {
            response.end(JSON.stringify(loadEnableBankingFixture('auth.json')))
            return
        }

        if (request.method === 'POST' && path === '/sessions') {
            response.end(JSON.stringify(loadEnableBankingFixture('session.json')))
            return
        }

        if (request.method === 'GET' && /^\/accounts\/[^/]+\/balances$/.test(path)) {
            response.end(JSON.stringify(loadEnableBankingFixture('balances.json')))
            return
        }

        if (request.method === 'GET' && /^\/accounts\/[^/]+\/transactions$/.test(path)) {
            response.end(JSON.stringify(loadEnableBankingFixture('transactions.json')))
            return
        }

        // Révocation d'une session PSD2 : Enable Banking répond 204.
        if (request.method === 'DELETE' && /^\/sessions\/[^/]+$/.test(path)) {
            response.statusCode = 204
            response.end()
            return
        }

        response.statusCode = 404
        response.end(JSON.stringify({ code: 404, message: 'Not found', error: 'NOT_FOUND' }))
    })

    await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => resolve())
    })

    const address = server.address()

    if (!address || typeof address === 'string') {
        throw new Error('Serveur Enable Banking de test non démarré')
    }

    return {
        url: `http://127.0.0.1:${address.port}`,
        calls,
        lastState: () => {
            const authCall = [...calls].reverse().find((call) => call.path === '/auth')
            const body = authCall?.body as { state?: unknown } | undefined

            return typeof body?.state === 'string' ? body.state : ''
        },
        close: () => new Promise<void>((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve())
        })
    }
}
