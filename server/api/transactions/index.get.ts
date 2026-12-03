import {z} from 'zod'
import {getUserTransactions} from "#server/services/transactions.service";
import {assertAccountOwnership} from "#server/utils/ownership";

const accountIdSchema = z.string().uuid({message: 'Identifiant de compte invalide'})

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)

    const rawAccountId = getQuery(event).accountId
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

    try {
        const transactions = await getUserTransactions(user.id, accountId)

        return {
            success: true,
            count: transactions.length,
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
