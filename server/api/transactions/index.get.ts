import {z} from 'zod'
import {countUserTransactions, getUserTransactions} from "#server/services/transactions.service";
import {assertAccountOwnership} from "#server/utils/ownership";
import {TRANSACTION_SOURCES, type TransactionSource} from "~~/shared/transactions";

const accountIdSchema = z.string().uuid({message: 'Identifiant de compte invalide'})
const limitSchema = z.coerce.number().int().min(1).max(500)
const offsetSchema = z.coerce.number().int().min(0)
const sourceSchema = z.enum(TRANSACTION_SOURCES)

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)

    const query = getQuery(event)

    const rawAccountId = query.accountId
    const accountId = typeof rawAccountId === 'string' && rawAccountId !== '' && rawAccountId !== 'all'
        ? rawAccountId
        : undefined

    if (accountId) {
        const parsed = accountIdSchema.safeParse(accountId)
        if (!parsed.success) {
            throw createError({statusCode: 400, message: parsed.error.issues[0]?.message})
        }

        // Un compte archivé reste consultable ; un compte d'un autre utilisateur est refusé.
        await assertAccountOwnership(parsed.data, user.id)
    }

    // Pagination optionnelle : sans `limit`, l'API conserve son comportement historique
    // (toutes les transactions), utilisé notamment par le dashboard.
    const rawSource = query.source
    let source: TransactionSource | undefined
    if (typeof rawSource === 'string' && rawSource !== '' && rawSource !== 'all') {
        const parsed = sourceSchema.safeParse(rawSource)
        if (!parsed.success) {
            throw createError({statusCode: 400, message: 'Le paramètre source doit valoir manual ou enablebanking'})
        }
        source = parsed.data
    }

    let limit: number | undefined
    if (query.limit !== undefined && query.limit !== '') {
        const parsed = limitSchema.safeParse(query.limit)
        if (!parsed.success) {
            throw createError({statusCode: 400, message: 'Le paramètre limit doit être un entier entre 1 et 500'})
        }
        limit = parsed.data
    }

    let offset = 0
    if (query.offset !== undefined && query.offset !== '') {
        const parsed = offsetSchema.safeParse(query.offset)
        if (!parsed.success) {
            throw createError({statusCode: 400, message: 'Le paramètre offset doit être un entier positif'})
        }
        offset = parsed.data
    }

    try {
        const transactions = await getUserTransactions(
            user.id,
            accountId,
            limit !== undefined ? {limit, offset} : {},
            source
        )
        const total = limit !== undefined
            ? await countUserTransactions(user.id, accountId, source)
            : transactions.length

        return {
            success: true,
            count: transactions.length,
            total,
            hasMore: limit !== undefined && offset + transactions.length < total,
            limit: limit ?? null,
            offset,
            transactions: transactions
        }
    } catch (error) {
        console.error('Erreur récupération transactions:', error)
        throw createError({
            statusCode: 500,
            statusMessage: 'Impossible de récupérer vos transactions'
        })
    }
})
