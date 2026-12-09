import { getQuery } from 'h3'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled } from '#server/utils/bankFeature'
import { recordBankEvent } from '#server/utils/bankTelemetry'
import { getBankStatus } from '#server/services/bank/connection.service'
import { BANK_SYNC_MAX_PER_DAY, BANK_SYNC_MIN_INTERVAL_HOURS } from '~~/shared/bank'

export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)
    const status = await getBankStatus(user.id)

    // Le wizard passe `?source=wizard` : la carte Paramètres interroge le même
    // endpoint et ne doit pas gonfler le haut du funnel.
    if (getQuery(event).source === 'wizard') {
        await recordBankEvent({
            userId: user.id,
            event: 'wizard_opened',
            step: 'account',
            outcome: 'success'
        })
    }

    return {
        enabled: true,
        ...status,
        limits: {
            syncMinIntervalHours: BANK_SYNC_MIN_INTERVAL_HOURS,
            syncMaxPerDay: BANK_SYNC_MAX_PER_DAY
        }
    }
})
