import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertAccountOwnership } from '#server/utils/ownership'
import { getDashboard } from '#server/services/dashboard.service'

const accountIdSchema = z.string().uuid({ message: 'Identifiant de compte invalide' })

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)

    const rawAccountId = getQuery(event).accountId
    const accountId = typeof rawAccountId === 'string' && rawAccountId !== '' && rawAccountId !== 'all'
        ? rawAccountId
        : undefined

    if (accountId) {
        const parsed = accountIdSchema.safeParse(accountId)
        if (!parsed.success) {
            throw createError({ statusCode: 400, message: parsed.error.issues[0]?.message })
        }

        await assertAccountOwnership(parsed.data, user.id)
    }

    return {
        success: true,
        ...await getDashboard(user.id, accountId)
    }
})
