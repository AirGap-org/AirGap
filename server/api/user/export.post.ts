import { z } from 'zod'
import { buildUserExport } from '#server/services/export.service'
import { getUserByEmail } from '#server/services/user.service'
import { requireAuth } from '#server/utils/auth'
import { verifyUserPassword } from '#server/utils/hashing'
import { enforceRateLimit } from '#server/utils/rateLimit'

const schema = z.object({
    password: z.string().max(1024).optional(),
})

const formatDate = (date: Date): string => date.toISOString().slice(0, 10)

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)

    await enforceRateLimit('export', user.id, 5)

    const result = await readValidatedBody(event, body => schema.safeParse(body ?? {}))
    if (!result.success) {
        throw createError({ statusCode: 400, message: 'Données invalides' })
    }

    if (user.authProvider === 'local') {
        if (!result.data.password) {
            throw createError({ statusCode: 400, message: 'Mot de passe requis pour exporter vos données' })
        }

        const userInDb = await getUserByEmail(user.email)
        if (!userInDb?.password) {
            throw createError({ statusCode: 400, message: 'Aucun mot de passe configuré' })
        }

        if (!await verifyUserPassword(userInDb.password, result.data.password)) {
            throw createError({ statusCode: 403, message: 'Mot de passe incorrect' })
        }
    }

    const payload = await buildUserExport(user.id)
    const filename = `airgap-export-${formatDate(new Date())}.json`

    setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
    setHeader(event, 'Cache-Control', 'no-store')

    return payload
})
