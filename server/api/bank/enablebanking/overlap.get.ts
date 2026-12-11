import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { getAccountTransactionOverlap } from '#server/services/accounts.service'
import { BANK_DEFAULT_HISTORY_DAYS, BANK_HISTORY_DAYS } from '~~/shared/bank'

const DAY_MS = 24 * 60 * 60 * 1000

const querySchema = z.object({
    days: z.coerce.number().int()
        .refine((value) => (BANK_HISTORY_DAYS as readonly number[]).includes(value), {
            message: 'Historique invalide'
        })
        .optional()
})

/**
 * Nombre de transactions déjà présentes par compte AirGap sur la période
 * demandée à la banque.
 *
 * L'écran de mapping s'en sert pour avertir qu'un nouvel import dupliquerait
 * un historique déjà saisi ou importé en CSV. Aucun libellé ni identifiant
 * bancaire n'est renvoyé : seulement des comptes et des volumes.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const parsed = querySchema.safeParse(getQuery(event))
    if (!parsed.success) {
        throw createError({
            statusCode: 400,
            message: parsed.error.issues[0]?.message ?? 'Paramètre days invalide'
        })
    }

    const days = parsed.data.days ?? BANK_DEFAULT_HISTORY_DAYS
    const since = new Date(Date.now() - days * DAY_MS)

    return {
        success: true,
        accounts: await getAccountTransactionOverlap(user.id, since)
    }
})
