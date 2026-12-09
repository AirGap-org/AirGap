import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { toBankHttpError } from '#server/utils/bankErrors'
import { getBankAccountsForMapping } from '#server/services/bank/accounts.service'

/**
 * Comptes de la session bancaire courante, pour l'écran de mapping.
 *
 * L'IBAN est masqué et aucun identifiant Enable Banking brut n'est exposé.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const result = await getBankAccountsForMapping(user.id).catch((error) => {
        throw toBankHttpError(error)
    })

    return {
        success: true,
        ...result
    }
})
