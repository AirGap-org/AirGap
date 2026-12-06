import { beforeAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { eq } from 'drizzle-orm'
import { Hash } from '@adonisjs/hash'
import { Scrypt } from '@adonisjs/hash/drivers/scrypt'
import { db } from '#server/db'
import { accounts, assoTransactionsCategories, transactions, users } from '~~/drizzle/schema'
import { resetDb } from '../helpers/db'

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

            if (!value || /max-age=0/i.test(part)) {
                this.cookies.delete(name)
            } else {
                this.cookies.set(name, value)
            }
        }
    }

    async request(path: string, options: RequestInit = {}): Promise<Response> {
        const headers = new Headers(options.headers)

        if (this.cookies.size > 0) {
            headers.set('cookie', this.cookieHeader)
        }

        if (options.body && !headers.has('content-type')) {
            headers.set('content-type', 'application/json')
        }

        const response = await fetch(url(path), { ...options, headers })
        const setCookie = response.headers.get('set-cookie')

        if (setCookie) {
            this.setCookieHeader(setCookie)
        }

        return response
    }

    async json<T = JsonObject>(path: string, options: RequestInit = {}): Promise<{ status: number; body: T }> {
        const response = await this.request(path, options)
        return { status: response.status, body: await readJson<T>(response) }
    }

    post<T = JsonObject>(path: string, body: unknown): Promise<{ status: number; body: T }> {
        return this.json<T>(path, { method: 'POST', body: JSON.stringify(body) })
    }

    patch<T = JsonObject>(path: string, body: unknown): Promise<{ status: number; body: T }> {
        return this.json<T>(path, { method: 'PATCH', body: JSON.stringify(body) })
    }

    delete<T = JsonObject>(path: string): Promise<{ status: number; body: T }> {
        return this.json<T>(path, { method: 'DELETE' })
    }
}

const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
const aliceEmail = `alice-${suffix}@example.com`
const bobEmail = `bob-${suffix}@example.com`
const password = 'mot-de-passe-e2e'

const alice = new ApiClient()
const bob = new ApiClient()

type RegisteredUser = { id: string; email: string; name: string }
type Category = { id: string; name: string; typeTransaction: string; userId: string | null }

let aliceUser: RegisteredUser
let aliceAccountId: string
let bobAccountId: string
let categoryId: string
let transactionId: string
let budgetId: string

const createCategory = async (client: ApiClient, name: string, typeTransaction = 'depense') => {
    const result = await client.post<{ category: Category }>('/api/categories', { name, typeTransaction })
    expect(result.status).toBe(200)
    return result.body.category
}

describe('E2E CRUD', () => {
    beforeAll(async () => {
        await resetDb()

        const aliceRegistration = await alice.post<{ user: RegisteredUser }>('/api/auth/register', {
            name: 'Alice E2E',
            email: aliceEmail,
            password
        })
        expect(aliceRegistration.status).toBe(200)
        aliceUser = aliceRegistration.body.user

        const bobRegistration = await bob.post<{ user: RegisteredUser }>('/api/auth/register', {
            name: 'Bob E2E',
            email: bobEmail,
            password
        })
        expect(bobRegistration.status).toBe(200)
        expect(bobRegistration.body.user.email).toBe(bobEmail)

        const [account] = await db.select({ id: accounts.id })
            .from(accounts)
            .where(eq(accounts.userId, aliceUser.id))

        expect(account?.id).toBeTruthy()
        aliceAccountId = account!.id

        const [bobAccount] = await db.select({ id: accounts.id })
            .from(accounts)
            .where(eq(accounts.userId, bobRegistration.body.user.id))

        expect(bobAccount?.id).toBeTruthy()
        bobAccountId = bobAccount!.id
    })

    it('inscription, session, utilisateur et dashboard', async () => {
        expect(aliceUser.email).toBe(aliceEmail)
        expect(alice.cookieHeader).toBeTruthy()

        const session = await alice.json<{ user: RegisteredUser }>('/api/_auth/session')
        expect(session.status).toBe(200)
        expect(session.body.user.id).toBe(aliceUser.id)

        expect((await alice.json('/api/user')).status).toBe(200)
        expect((await alice.json('/api/dashboard')).status).toBe(200)
    })

    it('login avec mauvais puis bon mot de passe', async () => {
        const wrong = await new ApiClient().post('/api/auth/login', {
            email: aliceEmail,
            password: 'mauvais-mot-de-passe'
        })
        expect(wrong.status).toBe(401)

        const client = new ApiClient()
        const login = await client.post<{ success?: boolean; requiresTwoFactor?: boolean }>('/api/auth/login', {
            email: aliceEmail,
            password
        })
        expect(login.status).toBe(200)
        expect(login.body.success).toBe(true)
        expect(client.cookieHeader).toBeTruthy()
    })

    it('CRUD catégories et protection des catégories globales', async () => {
        const category = await createCategory(alice, `Catégorie E2E ${suffix}`)
        categoryId = category.id

        const list = await alice.json<{ categories: Category[] }>('/api/categories')
        expect(list.status).toBe(200)
        expect(list.body.categories.some(entry => entry.id === categoryId)).toBe(true)

        const update = await alice.patch<{ category: Category }>(`/api/categories/${categoryId}`, {
            name: `Catégorie E2E modifiée ${suffix}`,
            typeTransaction: 'revenu'
        })
        expect(update.status).toBe(200)
        expect(update.body.category.typeTransaction).toBe('revenu')

        expect((await alice.json(`/api/categories/${categoryId}`)).status).toBe(200)
        expect((await alice.delete(`/api/categories/${categoryId}`)).status).toBe(200)
        expect((await alice.json(`/api/categories/${categoryId}`)).status).toBe(404)

        const globalCategory = list.body.categories.find(entry => entry.userId === null)
        expect(globalCategory).toBeTruthy()
        expect((await alice.patch(`/api/categories/${globalCategory!.id}`, { name: 'interdit' })).status).toBe(403)
        expect((await alice.delete(`/api/categories/${globalCategory!.id}`)).status).toBe(403)
        categoryId = globalCategory!.id
    })

    it('CRUD transaction avec vérification des associations', async () => {
        const created = await alice.post<{ transaction: { id: string } }>('/api/transactions', {
            amount: 42.5,
            description: `Transaction E2E ${suffix}`,
            date: '2026-11-10T00:00:00.000Z',
            accountId: null,
            typeTransaction: 'depense',
            categoryId
        })
        expect(created.status).toBe(200)
        transactionId = created.body.transaction.id

        const list = await alice.json<{ transactions: Array<{ id: string }> }>('/api/transactions')
        expect(list.status).toBe(200)
        expect(list.body.transactions.some(entry => entry.id === transactionId)).toBe(true)
        expect((await alice.json(`/api/transactions/${transactionId}`)).status).toBe(200)

        const updated = await alice.patch<{ transaction: { amount: string } }>(`/api/transactions/${transactionId}`, {
            amount: 55.5,
            description: `Transaction E2E modifiée ${suffix}`,
            categoryId
        })
        expect(updated.status).toBe(200)

        expect((await alice.delete(`/api/transactions/${transactionId}`)).status).toBe(200)
        expect((await alice.json(`/api/transactions/${transactionId}`)).status).toBe(404)

        const associations = await db.select()
            .from(assoTransactionsCategories)
            .where(eq(assoTransactionsCategories.transactionId, transactionId))
        expect(associations).toHaveLength(0)
    })

    it('CRUD budget', async () => {
        const created = await alice.post<{ budget: { id: string } }>('/api/budgets', {
            name: `Budget E2E ${suffix}`,
            amount: 300,
            startDate: '2026-11-01T00:00:00.000Z',
            endDate: '2026-11-30T00:00:00.000Z',
            accountId: aliceAccountId,
            categoryIds: [categoryId]
        })
        expect(created.status).toBe(200)
        budgetId = created.body.budget.id

        expect((await alice.json('/api/budgets')).status).toBe(200)
        expect((await alice.json(`/api/budgets/${budgetId}`)).status).toBe(200)

        const updated = await alice.patch(`/api/budgets/${budgetId}`, {
            name: `Budget E2E modifié ${suffix}`,
            amount: 350,
            categoryIds: [categoryId]
        })
        expect(updated.status).toBe(200)

        expect((await alice.delete(`/api/budgets/${budgetId}`)).status).toBe(200)
        expect((await alice.json(`/api/budgets/${budgetId}`)).status).toBe(404)
    })

    it('import CSV, déduplication et catégorie privée', async () => {
        const importedCategoryName = `Import E2E ${suffix}`
        const payload = {
            transactions: [
                {
                    date: '2026-11-12T00:00:00.000Z',
                    description: `Import un ${suffix}`,
                    amount: 19.99,
                    accountId: aliceAccountId,
                    categoryName: importedCategoryName,
                    typeTransaction: 'depense'
                },
                {
                    date: '2026-11-13T00:00:00.000Z',
                    description: `Import deux ${suffix}`,
                    amount: 29.99,
                    accountId: aliceAccountId,
                    categoryName: importedCategoryName,
                    typeTransaction: 'depense'
                }
            ]
        }

        const first = await alice.post<{ count: number }>('/api/transactions/import', payload)
        expect(first.status).toBe(200)
        expect(first.body.count).toBe(2)

        const second = await alice.post<{ count: number }>('/api/transactions/import', payload)
        expect(second.status).toBe(200)
        expect(second.body.count).toBe(0)

        const categoriesList = await alice.json<{ categories: Category[] }>('/api/categories')
        const importedCategory = categoriesList.body.categories.find(entry => entry.name === importedCategoryName)
        expect(importedCategory?.userId).toBe(aliceUser.id)

        const importedRows = await db.select()
            .from(transactions)
            .where(eq(transactions.accountId, aliceAccountId))
        expect(importedRows).toHaveLength(2)
    })

    it('import CSV : conserve les lignes valides quand une ligne est invalide', async () => {
        const accountResponse = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Import partiel ${suffix}`,
            accountType: 'courant'
        })
        expect(accountResponse.status).toBe(200)
        const accountId = accountResponse.body.account.id

        const response = await alice.post<{ count: number; skipped: Array<{ index: number; message: string }> }>(
            '/api/transactions/import',
            {
                transactions: [
                    { date: '2026-04-01T00:00:00.000Z', description: `Valide 1 ${suffix}`, amount: 10, accountId },
                    { date: '2026-04-02T00:00:00.000Z', description: `Valide 2 ${suffix}`, amount: 20, accountId },
                    { date: '2026-04-03T00:00:00.000Z', description: `Invalide ${suffix}`, amount: null, accountId }
                ]
            }
        )

        expect(response.status).toBe(200)
        expect(response.body.count).toBe(2)
        expect(response.body.skipped).toHaveLength(1)
        expect(response.body.skipped[0]?.index).toBe(2)

        const rows = await db.select().from(transactions).where(eq(transactions.accountId, accountId))
        expect(rows).toHaveLength(2)
    })

    it('classify et predict avec IA désactivée', async () => {
        const classify = await alice.post<{ aiEnabled: boolean; transactions: JsonObject[] }>('/api/transactions/classify', {
            transactions: [{ description: 'Test IA', amount: 10 }]
        })
        expect(classify.status).toBe(200)
        expect(classify.body.aiEnabled).toBe(false)
        expect(classify.body.transactions).toHaveLength(1)

        const predict = await alice.post('/api/transactions/predict', { libelle: 'Test IA', montant: 10 })
        expect(predict.status).toBe(503)
    })

    it('profil, email et mot de passe', async () => {
        const profile = await alice.patch('/api/user/profile', { name: 'Alice Modifiée' })
        expect(profile.status).toBe(200)

        const email = await alice.patch('/api/user/email', {
            email: `alice-new-${suffix}@example.com`,
            currentPassword: password
        })
        expect(email.status).toBe(200)

        const oldCookie = alice.cookieHeader

        const passwordUpdate = await alice.patch('/api/user/password', {
            currentPassword: password,
            newPassword: 'nouveau-mot-de-passe-e2e',
            confirmPassword: 'nouveau-mot-de-passe-e2e'
        })
        expect(passwordUpdate.status).toBe(200)

        const staleClient = new ApiClient()
        staleClient.setCookieHeader(oldCookie)
        expect((await staleClient.json('/api/user')).status).toBe(401)

        const relogin = await new ApiClient().post('/api/auth/login', {
            email: `alice-new-${suffix}@example.com`,
            password: 'nouveau-mot-de-passe-e2e'
        })
        expect(relogin.status).toBe(200)
    })

    it("refuse le changement d'email sans mot de passe ou avec un mot de passe incorrect", async () => {
        const missingPassword = await bob.patch('/api/user/email', {
            email: `bob-new-${suffix}@example.com`
        })
        expect(missingPassword.status).toBe(400)

        const wrongPassword = await bob.patch('/api/user/email', {
            email: `bob-new-${suffix}@example.com`,
            currentPassword: 'mauvais-mot-de-passe'
        })
        expect(wrongPassword.status).toBe(403)
    })

    it('isolation cross-user sur transactions et budgets', async () => {
        const bobCategory = await createCategory(bob, `Catégorie Bob ${suffix}`)

        const bobTransaction = await bob.post<{ transaction: { id: string } }>('/api/transactions', {
            amount: 10,
            description: `Transaction Bob ${suffix}`,
            date: '2026-11-14T00:00:00.000Z',
            accountId: null,
            typeTransaction: 'depense',
            categoryId: bobCategory.id
        })
        expect(bobTransaction.status).toBe(200)

        const bobBudget = await bob.post<{ budget: { id: string } }>('/api/budgets', {
            name: `Budget Bob ${suffix}`,
            amount: 100,
            startDate: '2026-11-01T00:00:00.000Z',
            endDate: '2026-11-30T00:00:00.000Z',
            accountId: bobAccountId,
            categoryIds: [bobCategory.id]
        })
        expect(bobBudget.status).toBe(200)

        expect((await alice.json(`/api/transactions/${bobTransaction.body.transaction.id}`)).status).toBe(404)
        expect((await alice.patch(`/api/transactions/${bobTransaction.body.transaction.id}`, { amount: 1 })).status).toBe(404)
        expect((await alice.delete(`/api/transactions/${bobTransaction.body.transaction.id}`)).status).toBe(404)

        expect((await alice.json(`/api/budgets/${bobBudget.body.budget.id}`)).status).toBe(404)
        expect((await alice.patch(`/api/budgets/${bobBudget.body.budget.id}`, { amount: 1 })).status).toBe(404)
        expect((await alice.delete(`/api/budgets/${bobBudget.body.budget.id}`)).status).toBe(404)

        expect((await bob.json(`/api/transactions/${bobTransaction.body.transaction.id}`)).status).toBe(200)
        expect((await bob.json(`/api/budgets/${bobBudget.body.budget.id}`)).status).toBe(200)
    })

    it('force la vérification 2FA d’une session ouverte quand elle est activée ailleurs', async () => {
        await db.update(users).set({ twoFactorEnabled: true }).where(eq(users.id, aliceUser.id))

        try {
            const response = await alice.post('/api/auth/2fa/setup', {})
            expect(response.status).toBe(403)
            expect(response.body.message).toContain('2FA')
        } finally {
            await db.update(users).set({ twoFactorEnabled: false }).where(eq(users.id, aliceUser.id))
            // La session marquée « 2FA en attente » se répare via l'endpoint de statut.
            expect((await alice.json('/api/auth/2fa/status')).status).toBe(200)
        }
    })

    it('santé, headers de sécurité et calendrier', async () => {
        const health = await new ApiClient().json('/api/health')
        expect(health.status).toBe(200)

        const providers = await new ApiClient().json<{ google: boolean; github: boolean }>('/api/auth/providers')
        expect(providers.status).toBe(200)
        expect(providers.body).toEqual({ google: false, github: false })

        const page = await new ApiClient().request('/login')
        expect(page.status).toBe(200)
        expect(page.headers.get('content-security-policy')).toContain('default-src')
        expect(page.headers.get('x-frame-options')).toBe('DENY')

        expect((await alice.json('/api/calendar/years')).status).toBe(200)
        expect((await alice.json('/api/calendar/months')).status).toBe(200)
        expect((await alice.json('/api/calendar/quarters')).status).toBe(200)
        expect((await alice.json('/api/calendar?year=2026&month=11')).status).toBe(200)
        expect((await alice.json('/api/calendar?year=2026&month=13')).status).toBe(400)
        expect((await alice.json('/api/calendar?year=2026&quarter=5')).status).toBe(400)
    })

    it('connecte un ancien compte scrypt et migre le hash vers bcrypt', async () => {
        const legacyEmail = `legacy-${suffix}@example.com`
        const legacyPassword = 'ancien-mot-de-passe-e2e'
        const hasher = new Hash(new Scrypt({}))
        const legacyHash = await hasher.make(legacyPassword)

        const [legacyUser] = await db.insert(users).values({
            email: legacyEmail,
            name: 'Legacy E2E',
            password: legacyHash,
            authProvider: 'local'
        }).returning()

        expect(legacyUser?.id).toBeTruthy()
        expect(legacyUser?.password?.startsWith('$scrypt$')).toBe(true)

        const client = new ApiClient()
        const login = await client.post('/api/auth/login', {
            email: legacyEmail,
            password: legacyPassword
        })
        expect(login.status).toBe(200)
        expect((await client.json('/api/user')).status).toBe(200)

        const [stored] = await db.select({ password: users.password })
            .from(users)
            .where(eq(users.id, legacyUser!.id))

        expect(stored?.password?.startsWith('$2')).toBe(true)
        expect(stored?.password?.startsWith('$scrypt$')).toBe(false)
    })

    it('gère les comptes multiples, les types personnalisés et les budgets liés', async () => {
        const livret = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Livret ${suffix}`,
            accountType: 'livret_a',
            openingBalance: 1000
        })
        expect(livret.status).toBe(200)
        const livretId = livret.body.account.id

        const custom = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Bourso ${suffix}`,
            accountType: 'autre',
            accountTypeLabel: 'Bourso',
            openingBalance: 500
        })
        expect(custom.status).toBe(200)
        const customId = custom.body.account.id

        const accounts = await alice.json<{ accounts: Array<{ id: string; currentBalance: number; isArchived: boolean }> }>('/api/accounts')
        expect(accounts.status).toBe(200)
        expect(accounts.body.accounts.find((account) => account.id === livretId)?.currentBalance).toBe(1000)
        expect(accounts.body.accounts.find((account) => account.id === customId)?.currentBalance).toBe(500)

        const category = await createCategory(alice, `Compte catégorie ${suffix}`)
        const transaction = await alice.post<{ transaction: { id: string } }>('/api/transactions', {
            amount: 10,
            description: `Dépense livret ${suffix}`,
            date: '2026-11-20T00:00:00.000Z',
            accountId: livretId,
            typeTransaction: 'depense',
            categoryId: category.id
        })
        expect(transaction.status).toBe(200)
        const transactionId = transaction.body.transaction.id

        const afterTransaction = await alice.json<{ accounts: Array<{ id: string; currentBalance: number }> }>('/api/accounts')
        expect(afterTransaction.body.accounts.find((account) => account.id === livretId)?.currentBalance).toBe(990)

        const budgetWithoutAccount = await alice.post('/api/budgets', {
            name: `Budget sans compte ${suffix}`,
            amount: 100,
            startDate: '2026-11-01T00:00:00.000Z',
            endDate: '2026-11-30T00:00:00.000Z',
            categoryIds: [category.id]
        })
        expect(budgetWithoutAccount.status).toBe(400)

        const budget = await alice.post('/api/budgets', {
            name: `Budget livret ${suffix}`,
            amount: 100,
            startDate: '2026-11-01T00:00:00.000Z',
            endDate: '2026-11-30T00:00:00.000Z',
            accountId: livretId,
            categoryIds: [category.id]
        })
        expect(budget.status).toBe(200)

        const budgets = await alice.json<{ budgets: Array<{ id: string; accountName: string }> }>('/api/budgets')
        expect(budgets.status).toBe(200)
        expect(budgets.body.budgets.find((entry) => entry.id === budget.body.budget.id)?.accountName).toContain('Livret')

        // Déplacer la transaction vers un autre compte la retire du budget d'origine.
        const move = await alice.patch(`/api/transactions/${transactionId}`, { accountId: customId })
        expect(move.status).toBe(200)

        const afterMove = await alice.json<{ accounts: Array<{ id: string; currentBalance: number }> }>('/api/accounts')
        expect(afterMove.body.accounts.find((account) => account.id === livretId)?.currentBalance).toBe(1000)
        expect(afterMove.body.accounts.find((account) => account.id === customId)?.currentBalance).toBe(490)

        const openingBalanceUpdate = await alice.patch(`/api/accounts/${livretId}`, { openingBalance: 2000 })
        expect(openingBalanceUpdate.status).toBe(400)

        expect((await bob.patch(`/api/accounts/${livretId}`, { accountName: 'Piraté' })).status).toBe(404)
        expect((await alice.delete(`/api/accounts/${livretId}`)).status).toBe(409)

        const archive = await alice.patch(`/api/accounts/${customId}`, { isArchived: true })
        expect(archive.status).toBe(200)

        const afterArchive = await alice.json<{ accounts: Array<{ id: string; isArchived: boolean }> }>('/api/accounts')
        expect(afterArchive.body.accounts.find((account) => account.id === customId)?.isArchived).toBe(true)
    })

    it('filtre les transactions par compte', async () => {
        const firstAccount = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Filtre A ${suffix}`,
            accountType: 'courant',
            openingBalance: 0
        })
        const secondAccount = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Filtre B ${suffix}`,
            accountType: 'courant',
            openingBalance: 0
        })
        expect(firstAccount.status).toBe(200)
        expect(secondAccount.status).toBe(200)

        const firstAccountId = firstAccount.body.account.id
        const secondAccountId = secondAccount.body.account.id
        const category = await createCategory(alice, `Filtre catégorie ${suffix}`)

        const firstTransaction = await alice.post<{ transaction: { id: string } }>('/api/transactions', {
            amount: 11,
            description: `Filtre A ${suffix}`,
            date: '2026-11-21T00:00:00.000Z',
            accountId: firstAccountId,
            typeTransaction: 'depense',
            categoryId: category.id
        })
        const secondTransaction = await alice.post<{ transaction: { id: string } }>('/api/transactions', {
            amount: 22,
            description: `Filtre B ${suffix}`,
            date: '2026-11-22T00:00:00.000Z',
            accountId: secondAccountId,
            typeTransaction: 'depense',
            categoryId: category.id
        })
        expect(firstTransaction.status).toBe(200)
        expect(secondTransaction.status).toBe(200)

        const onlyFirst = await alice.json<{ transactions: Array<{ id: string; accountId: string }> }>(
            `/api/transactions?accountId=${firstAccountId}`
        )
        expect(onlyFirst.status).toBe(200)
        expect(onlyFirst.body.transactions.every((transaction) => transaction.accountId === firstAccountId)).toBe(true)
        expect(onlyFirst.body.transactions.some((transaction) => transaction.id === firstTransaction.body.transaction.id)).toBe(true)
        expect(onlyFirst.body.transactions.some((transaction) => transaction.id === secondTransaction.body.transaction.id)).toBe(false)

        const allTransactions = await alice.json<{ transactions: Array<{ id: string }> }>('/api/transactions')
        expect(allTransactions.status).toBe(200)
        expect(allTransactions.body.transactions.some((transaction) => transaction.id === firstTransaction.body.transaction.id)).toBe(true)
        expect(allTransactions.body.transactions.some((transaction) => transaction.id === secondTransaction.body.transaction.id)).toBe(true)

        expect((await alice.json(`/api/transactions?accountId=${bobAccountId}`)).status).toBe(403)
        expect((await alice.json('/api/transactions?accountId=pas-un-uuid')).status).toBe(400)
    })

    it('pagine les transactions de façon optionnelle', async () => {
        const full = await alice.json<{
            transactions: Array<{ id: string }>
            count: number
            total: number
            hasMore: boolean
            limit: number | null
        }>('/api/transactions')
        expect(full.status).toBe(200)
        expect(full.body.limit).toBeNull()
        expect(full.body.hasMore).toBe(false)
        expect(full.body.total).toBe(full.body.transactions.length)
        expect(full.body.transactions.length).toBeGreaterThan(1)

        const firstPage = await alice.json<{
            transactions: Array<{ id: string }>
            count: number
            total: number
            hasMore: boolean
            limit: number
            offset: number
        }>('/api/transactions?limit=1&offset=0')
        expect(firstPage.status).toBe(200)
        expect(firstPage.body.count).toBe(1)
        expect(firstPage.body.transactions).toHaveLength(1)
        expect(firstPage.body.total).toBe(full.body.total)
        expect(firstPage.body.hasMore).toBe(true)

        const secondPage = await alice.json<{ transactions: Array<{ id: string }> }>('/api/transactions?limit=1&offset=1')
        expect(secondPage.status).toBe(200)
        expect(secondPage.body.transactions).toHaveLength(1)
        expect(secondPage.body.transactions[0]?.id).not.toBe(firstPage.body.transactions[0]?.id)

        const lastPage = await alice.json<{ hasMore: boolean }>(`/api/transactions?limit=2&offset=${full.body.total - 1}`)
        expect(lastPage.status).toBe(200)
        expect(lastPage.body.hasMore).toBe(false)

        expect((await alice.json('/api/transactions?limit=0')).status).toBe(400)
        expect((await alice.json('/api/transactions?limit=501')).status).toBe(400)
        expect((await alice.json('/api/transactions?offset=-1')).status).toBe(400)
    })

    it('filtre le dashboard et le calendrier par compte', async () => {
        const current = new Date()
        const currentMonthDate = new Date(current.getFullYear(), current.getMonth(), 10).toISOString()

        const firstAccount = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Dashboard A ${suffix}`,
            accountType: 'courant',
            openingBalance: 100
        })
        const secondAccount = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Dashboard B ${suffix}`,
            accountType: 'courant',
            openingBalance: 50
        })
        expect(firstAccount.status).toBe(200)
        expect(secondAccount.status).toBe(200)

        const firstAccountId = firstAccount.body.account.id
        const secondAccountId = secondAccount.body.account.id
        const category = await createCategory(alice, `Dashboard catégorie ${suffix}`)

        const createTransaction = (amount: number, typeTransaction: 'revenu' | 'depense', accountId: string, date: string) =>
            alice.post('/api/transactions', {
                amount,
                description: `Dashboard ${suffix}`,
                date,
                accountId,
                typeTransaction,
                categoryId: category.id
            })

        // Mouvement antérieur : entre dans le solde initial de l'année.
        expect((await createTransaction(200, 'revenu', firstAccountId, '2025-06-01T00:00:00.000Z')).status).toBe(200)
        expect((await createTransaction(100, 'revenu', firstAccountId, currentMonthDate)).status).toBe(200)
        expect((await createTransaction(30, 'depense', firstAccountId, currentMonthDate)).status).toBe(200)
        expect((await createTransaction(20, 'depense', secondAccountId, currentMonthDate)).status).toBe(200)

        const firstDashboard = await alice.json<{
            netWorth: number
            selectedAccountId: string | null
            currentPeriod: { income: number; expense: number }
        }>(`/api/dashboard?accountId=${firstAccountId}`)
        expect(firstDashboard.status).toBe(200)
        expect(firstDashboard.body.selectedAccountId).toBe(firstAccountId)
        expect(firstDashboard.body.netWorth).toBe(370)
        expect(firstDashboard.body.currentPeriod.income).toBe(100)
        expect(firstDashboard.body.currentPeriod.expense).toBe(30)

        const secondDashboard = await alice.json<{
            netWorth: number
            currentPeriod: { income: number; expense: number }
        }>(`/api/dashboard?accountId=${secondAccountId}`)
        expect(secondDashboard.status).toBe(200)
        expect(secondDashboard.body.netWorth).toBe(30)
        expect(secondDashboard.body.currentPeriod.income).toBe(0)
        expect(secondDashboard.body.currentPeriod.expense).toBe(20)

        const allDashboard = await alice.json<{ currentPeriod: { income: number; expense: number } }>('/api/dashboard')
        expect(allDashboard.status).toBe(200)
        expect(allDashboard.body.currentPeriod.income).toBe(100)
        expect(allDashboard.body.currentPeriod.expense).toBe(50)

        const firstCalendar = await alice.json<{
            initialBalance: number
            transactions: Array<{ accountId?: string }>
        }>(`/api/calendar?year=${current.getFullYear()}&accountId=${firstAccountId}`)
        expect(firstCalendar.status).toBe(200)
        expect(firstCalendar.body.initialBalance).toBe(300)
        expect(firstCalendar.body.transactions).toHaveLength(2)

        const allCalendar = await alice.json<{ initialBalance: number }>(`/api/calendar?year=${current.getFullYear()}`)
        expect(allCalendar.status).toBe(200)
        expect(allCalendar.body.initialBalance).toBeGreaterThanOrEqual(350)

        expect((await alice.json(`/api/dashboard?accountId=${bobAccountId}`)).status).toBe(403)
        expect((await alice.json(`/api/calendar?year=${current.getFullYear()}&accountId=${bobAccountId}`)).status).toBe(403)
        expect((await alice.json('/api/dashboard?accountId=pas-un-uuid')).status).toBe(400)
        expect((await alice.json(`/api/calendar?year=${current.getFullYear()}&accountId=pas-un-uuid`)).status).toBe(400)
    })

    it('enregistre un taux annuel sur les comptes d’épargne uniquement', async () => {
        const savings = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Livret taux ${suffix}`,
            accountType: 'ldds',
            openingBalance: 1200,
            interestRate: 3.5
        })
        expect(savings.status).toBe(200)

        const current = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Courant taux ${suffix}`,
            accountType: 'courant',
            openingBalance: 0,
            interestRate: 9
        })
        expect(current.status).toBe(200)

        const accounts = await alice.json<{ accounts: Array<{ id: string; interestRate: number | null }> }>('/api/accounts')
        expect(accounts.body.accounts.find((account) => account.id === savings.body.account.id)?.interestRate).toBe(3.5)
        expect(accounts.body.accounts.find((account) => account.id === current.body.account.id)?.interestRate).toBeNull()

        const update = await alice.patch(`/api/accounts/${savings.body.account.id}`, { interestRate: 4.2 })
        expect(update.status).toBe(200)

        const updated = await alice.json<{ accounts: Array<{ id: string; interestRate: number | null }> }>('/api/accounts')
        expect(updated.body.accounts.find((account) => account.id === savings.body.account.id)?.interestRate).toBe(4.2)

        expect((await alice.patch(`/api/accounts/${savings.body.account.id}`, { interestRate: 150 })).status).toBe(400)
    })

    it('crée, liste et supprime un virement entre deux comptes', async () => {
        const now = new Date().toISOString()

        const origin = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Virement A ${suffix}`,
            accountType: 'courant',
            openingBalance: 1000
        })
        const destination = await alice.post<{ account: { id: string } }>('/api/accounts', {
            accountName: `Virement B ${suffix}`,
            accountType: 'livret_a',
            openingBalance: 0
        })
        expect(origin.status).toBe(200)
        expect(destination.status).toBe(200)

        const originId = origin.body.account.id
        const destinationId = destination.body.account.id

        const dashboardBefore = await alice.json<{ currentPeriod: { income: number; expense: number } }>('/api/dashboard')
        expect(dashboardBefore.status).toBe(200)

        const created = await alice.post<{
            transferId: string
            transfer: { outgoing: { id: string; transferDirection: string } }
        }>('/api/transactions/transfers', {
            amount: 250,
            date: now,
            fromAccountId: originId,
            toAccountId: destinationId,
            description: `Virement E2E ${suffix}`
        })
        expect(created.status).toBe(200)
        expect(created.body.transfer.outgoing.transferDirection).toBe('out')

        const accounts = await alice.json<{ accounts: Array<{ id: string; currentBalance: number }> }>('/api/accounts')
        expect(accounts.body.accounts.find((account) => account.id === originId)?.currentBalance).toBe(750)
        expect(accounts.body.accounts.find((account) => account.id === destinationId)?.currentBalance).toBe(250)

        // Ni revenu ni dépense : les KPI de la période ne bougent pas.
        const dashboardAfter = await alice.json<{ currentPeriod: { income: number; expense: number } }>('/api/dashboard')
        expect(dashboardAfter.body.currentPeriod.income).toBe(dashboardBefore.body.currentPeriod.income)
        expect(dashboardAfter.body.currentPeriod.expense).toBe(dashboardBefore.body.currentPeriod.expense)

        const originList = await alice.json<{
            transactions: Array<{ transferDirection: string | null; transferAccountName: string | null }>
        }>(`/api/transactions?accountId=${originId}`)
        expect(originList.status).toBe(200)
        expect(originList.body.transactions).toHaveLength(1)
        expect(originList.body.transactions[0]?.transferDirection).toBe('out')
        expect(originList.body.transactions[0]?.transferAccountName).toContain('Virement B')

        expect((await alice.patch(`/api/transactions/${created.body.transfer.outgoing.id}`, { amount: 10 })).status).toBe(400)

        expect((await alice.post('/api/transactions/transfers', {
            amount: 10,
            date: now,
            fromAccountId: originId,
            toAccountId: originId
        })).status).toBe(400)

        expect((await alice.post('/api/transactions/transfers', {
            amount: 10,
            date: now,
            fromAccountId: originId,
            toAccountId: bobAccountId
        })).status).toBe(403)

        expect((await alice.delete(`/api/transactions/${created.body.transfer.outgoing.id}`)).status).toBe(200)

        const remaining = await alice.json<{ transactions: Array<{ transferId: string | null }> }>('/api/transactions')
        expect(remaining.body.transactions.some((transaction) => transaction.transferId === created.body.transferId)).toBe(false)
    })
})
