import { z } from 'zod'
import { bulkUpdateTransactions } from '#server/services/transactions.service'
import { assertAccountAvailable } from '#server/utils/ownership'
import { assertCategoryOwnership } from '#server/utils/categories'
import { rethrowIfHttpError } from '#server/utils/errors'

const idsSchema = z.array(z.string().uuid({ message: 'Identifiant de transaction invalide' }))
    .min(1, { message: 'Sélectionnez au moins une transaction' })
    .max(500, { message: 'Trop de transactions sélectionnées' })

const bulkSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('category'),
        ids: idsSchema,
        categoryId: z.string().uuid({ message: 'Identifiant de catégorie invalide' }).nullable(),
    }),
    z.object({
        action: z.literal('account'),
        ids: idsSchema,
        accountId: z.string().uuid({ message: 'Identifiant de compte invalide' }),
    }),
    z.object({
        action: z.literal('type'),
        ids: idsSchema,
        typeTransaction: z.enum(['revenu', 'depense']),
    }),
])

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)

    const body = await readValidatedBody(event, (value) => bulkSchema.safeParse(value))
    if (!body.success) {
        throw createError({ statusCode: 400, message: body.error.issues[0]?.message })
    }

    if (body.data.action === 'category') {
        await assertCategoryOwnership(body.data.categoryId, user.id)
    } else if (body.data.action === 'account') {
        await assertAccountAvailable(body.data.accountId, user.id)
    }

    try {
        const count = await bulkUpdateTransactions(user.id, body.data.ids, body.data)
        return { success: true, count }
    } catch (error) {
        rethrowIfHttpError(error)
        console.error('Erreur mise à jour groupée des transactions:', error)
        throw createError({
            statusCode: 500,
            message: 'Impossible de mettre à jour les transactions sélectionnées',
        })
    }
})
