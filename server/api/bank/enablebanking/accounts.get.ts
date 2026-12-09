import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { toBankErrorPayload, toBankHttpError } from '#server/utils/bankErrors'
import { bankEventDuration, recordBankEvent } from '#server/utils/bankTelemetry'
import { getBankAccountsForMapping } from '#server/services/bank/accounts.service'

/**
 * Comptes de la session bancaire courante, pour l'écran de mapping.
 *
 * L'IBAN est masqué et aucun identifiant Enable Banking brut n'est exposé.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)
    const startedAt = Date.now()

    try {
        const result = await getBankAccountsForMapping(user.id)

        await recordBankEvent({
            userId: user.id,
            event: 'mapping_viewed',
            step: 'mapping',
            outcome: 'success',
            durationMs: bankEventDuration(startedAt)
        })

        return {
            success: true,
            ...result
        }
    } catch (error) {
        await recordBankEvent({
            userId: user.id,
            event: 'mapping_viewed',
            step: 'mapping',
            outcome: 'error',
            errorCode: toBankErrorPayload(error).code,
            durationMs: bankEventDuration(startedAt)
        })

        throw toBankHttpError(error)
    }
})
