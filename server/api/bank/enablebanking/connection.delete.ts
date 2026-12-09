import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { bankError } from '#server/utils/bankErrors'
import { recordBankEvent } from '#server/utils/bankTelemetry'
import { disconnectBankConnection } from '#server/services/bank/lifecycle.service'

const bodySchema = z.object({
    deleteImportedTransactions: z.boolean().optional()
}).strict()

/**
 * Déconnecte la banque de l'utilisateur.
 *
 * Les sessions sont révoquées côté Enable Banking (best-effort), la clé et la
 * connexion sont supprimées. Les transactions importées sont conservées sauf
 * demande explicite `deleteImportedTransactions: true`.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const rawBody = await readBody(event).catch(() => undefined)
    const parsed = bodySchema.safeParse(rawBody ?? {})

    if (!parsed.success) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const result = await disconnectBankConnection(user.id, {
        deleteImportedTransactions: parsed.data.deleteImportedTransactions
    }, {
        baseUrl: getBankApiBaseUrl()
    })

    if (result.disconnected) {
        await recordBankEvent({
            userId: user.id,
            event: 'connection_disconnected',
            outcome: 'success'
        })
    }

    return {
        success: true,
        ...result
    }
})
