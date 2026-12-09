import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { bankError } from '#server/utils/bankErrors'
import { recordBankEvent } from '#server/utils/bankTelemetry'
import { rollbackBankSyncRun } from '#server/services/bank/sync.service'

const paramsSchema = z.object({ id: z.uuid() })

/**
 * Annule un lot d'import bancaire.
 *
 * Les transactions importées par ce run sont supprimées ; les autres
 * synchronisations et les écritures manuelles restent intactes.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const params = await getValidatedRouterParams(event, (value) => paramsSchema.safeParse(value))

    if (!params.success) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const result = await rollbackBankSyncRun(user.id, params.data.id)

    await recordBankEvent({
        userId: user.id,
        event: 'sync_cancelled',
        outcome: 'success'
    })

    return {
        success: true,
        ...result
    }
})
