import { z } from 'zod'
import { getUserByEmail, softDeleteUser } from '#server/services/user.service'
import { revokeBankAccessForUser } from '#server/services/bank/lifecycle.service'
import { requireAuth } from '#server/utils/auth'
import { verifyUserPassword } from '#server/utils/hashing'
import { enforceRateLimit } from '#server/utils/rateLimit'

const deleteSchema = z.object({
    password: z.string().max(1024).optional()
})

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)

    await enforceRateLimit('account-delete', user.id, 5)

    const result = await readValidatedBody(event, body => deleteSchema.safeParse(body))
    if (!result.success) throw createError({ statusCode: 400, message: 'Données invalides' })

    const userInDb = await getUserByEmail(user.email)
    if (!userInDb) throw createError({ statusCode: 404, message: 'Utilisateur introuvable' })

    if (user.authProvider === 'local') {
        if (!result.data.password) {
            throw createError({ statusCode: 400, message: 'Mot de passe requis' })
        }

        if (!userInDb.password) {
            throw createError({ statusCode: 400, message: 'Aucun mot de passe configuré' })
        }

        if (!await verifyUserPassword(userInDb.password, result.data.password)) {
            throw createError({ statusCode: 403, message: 'Mot de passe incorrect' })
        }
    }

    // Retire le consentement PSD2 et la clé chiffrée avant l'anonymisation.
    // Best-effort : une panne Enable Banking ne bloque pas la suppression.
    await revokeBankAccessForUser(user.id)

    await softDeleteUser(user.id)
    await clearUserSession(event)

    return { success: true }
})
