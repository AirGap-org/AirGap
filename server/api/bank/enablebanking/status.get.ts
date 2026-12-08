import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { getBankStatus } from '#server/services/bank/connection.service'
import { BANK_SYNC_MAX_PER_DAY, BANK_SYNC_MIN_INTERVAL_HOURS } from '~~/shared/bank'

export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)
    const status = await getBankStatus(user.id)

    return {
        enabled: true,
        ...status,
        limits: {
            syncMinIntervalHours: BANK_SYNC_MIN_INTERVAL_HOURS,
            syncMaxPerDay: BANK_SYNC_MAX_PER_DAY
        }
    }
})
