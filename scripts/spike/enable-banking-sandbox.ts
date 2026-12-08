/**
 * Spike Enable Banking — à lancer manuellement en Sandbox.
 *
 * Ce script est volontairement autonome (node:crypto + fetch, aucune dépendance)
 * et ne fait partie ni du runtime Nitro ni de la CI. Il sert à valider le flux
 * AIS avant d'implémenter le socle de production (#240).
 *
 * Variables :
 *   EB_APP_ID            App ID retourné par le control panel (obligatoire)
 *   EB_PRIVATE_KEY_PATH  clé privée PEM (défaut .data/spike/private.key)
 *   EB_REDIRECT_URL      URL enregistrée pour l'app (défaut http://localhost:3101/callback)
 *   EB_ASPSP_NAME        banque (défaut Nordea)
 *   EB_ASPSP_COUNTRY     pays (défaut FI)
 *   EB_PSU_TYPE          personal | business (défaut personal)
 *   EB_API_BASE          défaut https://api.enablebanking.com
 *   EB_SPIKE_OUT         dossier des réponses brutes (défaut .data/spike/run)
 *
 * Exemples :
 *   npx tsx scripts/spike/enable-banking-sandbox.ts
 *   npx tsx scripts/spike/enable-banking-sandbox.ts --step=application
 *   npx tsx scripts/spike/enable-banking-sandbox.ts --code=<code>
 *
 * Aucun secret n'est écrit dans le dépôt : les sorties vont dans .data/ (ignoré)
 * et ne contiennent jamais la clé privée ni le JWT.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

type Json = Record<string, unknown>
type Step = 'application' | 'aspsps' | 'auth' | 'session' | 'balances' | 'transactions' | 'errors' | 'all'

const API_BASE = process.env.EB_API_BASE ?? 'https://api.enablebanking.com'
const APP_ID = process.env.EB_APP_ID ?? ''
const PRIVATE_KEY_PATH = process.env.EB_PRIVATE_KEY_PATH ?? '.data/spike/private.key'
const REDIRECT_URL = process.env.EB_REDIRECT_URL ?? 'http://localhost:3101/callback'
const ASPSP_NAME = process.env.EB_ASPSP_NAME ?? 'Nordea'
const ASPSP_COUNTRY = process.env.EB_ASPSP_COUNTRY ?? 'FI'
const PSU_TYPE = process.env.EB_PSU_TYPE ?? 'personal'
const OUT_DIR = process.env.EB_SPIKE_OUT ?? '.data/spike/run'

const args = new Map<string, string>()
for (const arg of process.argv.slice(2)) {
    const [key, ...rest] = arg.replace(/^--/, '').split('=')
    if (key) args.set(key, rest.join('=') || 'true')
}

const step = (args.get('step') ?? 'all') as Step
const codeFromCli = args.get('code') ?? ''

const asJson = (value: unknown): Json =>
    typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Json : {}

const asJsonArray = (value: unknown): Json[] =>
    Array.isArray(value) ? value.map(asJson) : []

const base64url = (value: string): string => Buffer.from(value).toString('base64url')

let cachedJwt = ''

const getJwt = (): string => {
    if (cachedJwt) return cachedJwt

    const privateKey = crypto.createPrivateKey(fs.readFileSync(PRIVATE_KEY_PATH))
    const now = Math.floor(Date.now() / 1000)
    const header = { typ: 'JWT', alg: 'RS256', kid: APP_ID }
    const payload = {
        iss: 'enablebanking.com',
        aud: 'api.enablebanking.com',
        iat: now,
        exp: now + 3600,
    }
    const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`
    const signature = crypto.sign('sha256', Buffer.from(signingInput), {
        key: privateKey,
        padding: crypto.constants.RSA_PKCS1_PADDING,
    })

    cachedJwt = `${signingInput}.${signature.toString('base64url')}`
    return cachedJwt
}

const save = (name: string, data: unknown): void => {
    fs.mkdirSync(OUT_DIR, { recursive: true })
    fs.writeFileSync(path.join(OUT_DIR, name), `${JSON.stringify(data, null, 2)}\n`)
}

type ApiResponse = {
    status: number
    body: unknown
}

const request = async (method: string, endpoint: string, body?: unknown): Promise<ApiResponse> => {
    const response = await fetch(`${API_BASE}${endpoint}`, {
        method,
        headers: {
            Authorization: `Bearer ${getJwt()}`,
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    let parsed: unknown = text
    try {
        parsed = JSON.parse(text)
    } catch {
        // Certaines réponses d'erreur ne sont pas du JSON : on garde le texte.
    }

    console.log(`${method} ${endpoint} -> ${response.status}`)
    return { status: response.status, body: parsed }
}

const accountUid = (account: Json): string =>
    typeof account.uid === 'string' ? account.uid : ''

const accountsOf = (session: Json): Json[] => asJsonArray(session.accounts)

const applicationStep = async (): Promise<void> => {
    const { status, body } = await request('GET', '/application')
    save('application.json', body)
    const application = asJson(body)

    console.log(`Application : ${String(application.name)} (${String(application.environment)})`)
    console.log(`Active : ${String(application.active)}`)
    console.log(`Services : ${Array.isArray(application.services) ? application.services.join(', ') : '?'}`)
    console.log(`Redirect URLs : ${Array.isArray(application.redirect_urls) ? application.redirect_urls.join(', ') : '?'}`)

    if (status !== 200) throw new Error('GET /application a échoué')
    if (application.active !== true) throw new Error('Application inactive')
}

const aspspsStep = async (country: string): Promise<void> => {
    const { status, body } = await request('GET', `/aspsps?country=${country}`)
    save(`aspsps-${country}.json`, body)
    const list = asJsonArray(asJson(body).aspsps)

    console.log(`${list.length} ASPSP pour ${country} : ${list.map(item => String(item.name)).join(', ')}`)
    console.log(list.some(item => item.name === 'Mock ASPSP') ? 'Mock ASPSP présent' : 'Mock ASPSP absent')

    if (status !== 200) throw new Error('GET /aspsps a échoué')
}

const waitForCallback = (expectedState: string): Promise<string> => {
    const redirect = new URL(REDIRECT_URL)
    if (redirect.protocol !== 'http:') {
        throw new Error('Le callback local doit être en http://. Utilise --code=<code> avec une URL distante.')
    }

    const port = Number(redirect.port || '80')

    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const url = new URL(req.url ?? '/', redirect.origin)
            if (url.pathname !== redirect.pathname) {
                res.writeHead(404).end('Not found')
                return
            }

            const state = url.searchParams.get('state')
            const code = url.searchParams.get('code')
            const error = url.searchParams.get('error')
            const errorDescription = url.searchParams.get('error_description')

            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
            res.end(`<!doctype html><meta charset="utf-8"><h1>AirGap spike</h1><pre>${JSON.stringify({ error, errorDescription })}</pre>`)

            server.close()

            if (state !== expectedState) {
                reject(new Error(`State inattendu : ${state ?? 'absent'}`))
                return
            }
            if (error) {
                reject(new Error(`Callback en erreur : ${error} ${errorDescription ?? ''}`))
                return
            }
            if (!code) {
                reject(new Error('Callback sans code'))
                return
            }

            resolve(code)
        })

        server.listen(port, () => console.log(`Callback en écoute sur ${REDIRECT_URL}`))

        const timeout = setTimeout(() => {
            server.close()
            reject(new Error('Timeout : aucun callback reçu'))
        }, 10 * 60 * 1000)
        server.on('close', () => clearTimeout(timeout))
    })
}

const authStep = async (): Promise<string> => {
    const state = crypto.randomBytes(32).toString('hex')
    const validUntil = new Date(Date.now() + 24 * 3600 * 1000).toISOString()
    const { status, body } = await request('POST', '/auth', {
        access: { valid_until: validUntil },
        aspsp: { name: ASPSP_NAME, country: ASPSP_COUNTRY },
        state,
        redirect_url: REDIRECT_URL,
        psu_type: PSU_TYPE,
        language: 'fr',
    })
    save('auth.json', body)

    const auth = asJson(body)
    if (status !== 200 || typeof auth.url !== 'string') throw new Error('POST /auth a échoué')

    console.log(`\nOuvre cette URL dans ton navigateur :\n${auth.url}\n`)
    return waitForCallback(state)
}

const sessionStep = async (code: string): Promise<Json> => {
    const { status, body } = await request('POST', '/sessions', { code })
    save('session.json', body)

    if (status !== 200) throw new Error('POST /sessions a échoué')

    const session = asJson(body)
    console.log(`Session ${String(session.session_id)} — ${accountsOf(session).length} compte(s)`)
    return session
}

const balancesStep = async (session: Json): Promise<void> => {
    for (const [index, account] of accountsOf(session).entries()) {
        const uid = accountUid(account)
        if (!uid) continue

        const { status, body } = await request('GET', `/accounts/${uid}/balances`)
        save(`balances-${index + 1}.json`, body)
        const balances = asJsonArray(asJson(body).balances)
        const booked = balances.find(item => item.balance_type === 'ITBD')
        const bookedAmount = booked ? asJson(booked.balance_amount) : {}

        console.log(`Compte ${index + 1} : ${balances.length} solde(s)${booked ? `, ITBD=${String(bookedAmount.amount)} ${String(bookedAmount.currency)}` : ''}`)
        if (status !== 200) console.log(`  balances HTTP ${status}`)
    }
}

const transactionsStep = async (session: Json): Promise<void> => {
    for (const [index, account] of accountsOf(session).entries()) {
        const uid = accountUid(account)
        if (!uid) continue

        let cursor = ''
        let total = 0
        let page = 0

        do {
            const query = cursor ? `?continuation_key=${encodeURIComponent(cursor)}` : ''
            const { status, body } = await request('GET', `/accounts/${uid}/transactions${query}`)
            if (page === 0) save(`transactions-${index + 1}.json`, body)

            const transactions = asJsonArray(asJson(body).transactions)
            total += transactions.length
            cursor = typeof asJson(body).continuation_key === 'string' ? String(asJson(body).continuation_key) : ''
            page += 1

            if (status !== 200) {
                console.log(`  transactions HTTP ${status}`)
                break
            }
        } while (cursor && page < 20)

        console.log(`Compte ${index + 1} : ${total} transaction(s) sur ${page} page(s)`)
    }
}

const errorsStep = async (): Promise<void> => {
    const unauthorized = await fetch(`${API_BASE}/application`, {
        headers: { Authorization: 'Bearer invalide' },
    })
    const unauthorizedBody = await unauthorized.text()
    save('error-401.json', unauthorizedBody)
    console.log(`401 -> ${unauthorized.status} ${unauthorizedBody}`)

    const state = crypto.randomBytes(32).toString('hex')
    const badRedirect = await request('POST', '/auth', {
        access: { valid_until: new Date(Date.now() + 24 * 3600 * 1000).toISOString() },
        aspsp: { name: ASPSP_NAME, country: ASPSP_COUNTRY },
        state,
        redirect_url: `${REDIRECT_URL}/`,
        psu_type: PSU_TYPE,
    })
    save('error-redirect-not-allowed.json', badRedirect.body)
    console.log(`redirect avec slash final -> ${badRedirect.status}`)
    console.log('403 / 429 / 0 compte : non reproductibles en Sandbox, voir docs/spikes/enable-banking-sandbox.md')
}

const main = async (): Promise<void> => {
    const steps: Step[] = ['application', 'aspsps', 'auth', 'session', 'balances', 'transactions', 'errors', 'all']
    if (!steps.includes(step)) throw new Error(`Étape inconnue : ${step} (${steps.join(', ')})`)
    if (!APP_ID) throw new Error('EB_APP_ID manquant')
    if (!fs.existsSync(PRIVATE_KEY_PATH)) throw new Error(`Clé privée introuvable : ${PRIVATE_KEY_PATH}`)

    console.log(`Application ${APP_ID} — ${API_BASE}`)

    if (step === 'application' || step === 'all') await applicationStep()
    if (step === 'aspsps' || step === 'all') await aspspsStep('FR')

    if (step === 'errors') {
        await errorsStep()
        return
    }

    if (step === 'auth' || step === 'session' || step === 'balances' || step === 'transactions' || step === 'all') {
        const code = codeFromCli || await authStep()
        const session = await sessionStep(code)
        if (step === 'all' || step === 'balances') await balancesStep(session)
        if (step === 'all' || step === 'transactions') await transactionsStep(session)
    }

    if (step === 'all') await errorsStep()
}

main().catch((error: unknown) => {
    console.error('Spike échoué :', error instanceof Error ? error.message : error)
    process.exit(1)
})
