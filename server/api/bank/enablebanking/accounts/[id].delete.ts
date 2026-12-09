import { z } from 'zod'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { bankError } from '#server/utils/bankErrors'
import { recordBankEvent } from '#server/utils/bankTelemetry'
import { unlinkBankAccount } from '#server/services/bank/lifecycle.service'

const paramsSchema = z.object({ id: z.uuid() })

/**
 * Délie un compte bancaire Enable Banking.
 *
 * Les transactions déjà importées restent dans le compte AirGap d'origine.
 * Le compte bancaire passe en `ignored` et ne sera plus synchronisé tant que
 * l'utilisateur ne le remappe pas explicitement.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const params = await getValidatedRouterParams(event, (value) => paramsSchema.safeParse(value))

    if (!params.success) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const result = await unlinkBankAccount(user.id, params.data.id)

    await recordBankEvent({
        userId: user.id,
        event: 'account_unlinked',
        outcome: 'success'
    })

    return {
        success: true,
        ...result
    }
})
