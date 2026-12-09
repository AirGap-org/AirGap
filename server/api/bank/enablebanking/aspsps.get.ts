import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { bankError, enforceBankRateLimit, toBankHttpError } from '#server/utils/bankErrors'
import { listBankAspsps } from '#server/services/bank/aspsps.service'
import {
    BANK_ASPSP_RATE_LIMIT,
    BANK_ASPSP_SEARCH_MAX_LENGTH,
    BANK_DEFAULT_COUNTRY
} from '~~/shared/bank'

const querySchema = z.object({
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default(BANK_DEFAULT_COUNTRY),
    search: z.string().trim().max(BANK_ASPSP_SEARCH_MAX_LENGTH).optional()
}).strict()

/**
 * Liste des banques disponibles pour un pays.
 *
 * Aucun identifiant bancaire n'est renvoyé : seulement le nom, le pays et les
 * métadonnées utiles au choix de la banque.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    await enforceBankRateLimit('bank-aspsps', user.id, BANK_ASPSP_RATE_LIMIT, event)

    const parsed = querySchema.safeParse(getQuery(event))

    if (!parsed.success) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const result = await listBankAspsps(user.id, parsed.data, {
        baseUrl: getBankApiBaseUrl()
    }).catch((error) => {
        throw toBankHttpError(error)
    })

    return {
        success: true,
        ...result
    }
})
