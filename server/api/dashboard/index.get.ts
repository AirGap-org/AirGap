import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertAccountOwnership } from '#server/utils/ownership'
import { getDashboard } from '#server/services/dashboard.service'

const accountIdSchema = z.string().uuid({ message: 'Identifiant de compte invalide' })
const periodSchema = z.enum(['month', 'quarter', 'year']).catch('month')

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
            throw createError({ statusCode: 400, message: parsed.error.issues[0]?.message })
        }

        await assertAccountOwnership(parsed.data, user.id)
    }

    const period = periodSchema.parse(query.period)

    return {
        success: true,
        ...await getDashboard(user.id, accountId, period)
    }
})
