import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { getRecentBankSyncRuns } from '#server/services/bank/sync.service'

/** Historique des synchronisations bancaires de l'utilisateur. */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const runs = await getRecentBankSyncRuns(user.id)

    return { runs }
})
