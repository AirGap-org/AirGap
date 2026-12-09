import { getRequestHeader } from 'h3'
import { BANK_VERIFY_RATE_LIMIT } from '~~/shared/bank'
import { requireAuth } from '#server/utils/auth'
import { getClientIP } from '#server/utils/clientIP'
import { assertBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { enforceBankRateLimit, toBankErrorPayload } from '#server/utils/bankErrors'
import { bankEventDuration, recordBankEvent } from '#server/utils/bankTelemetry'
import { verifyBankConnection } from '#server/services/bank/connection.service'

export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    await enforceBankRateLimit(
        'bank-verify',
        user.id,
        BANK_VERIFY_RATE_LIMIT,
        event
    )

    const userAgent = getRequestHeader(event, 'user-agent')?.slice(0, 512)
    const ip = getClientIP(event)
    const startedAt = Date.now()

    try {
        const result = await verifyBankConnection(user.id, {
            ip: ip === 'unknown' ? undefined : ip,
            userAgent
        }, {
            baseUrl: getBankApiBaseUrl()
        })

        await recordBankEvent({
            userId: user.id,
            event: 'verification_completed',
            outcome: 'success',
            durationMs: bankEventDuration(startedAt)
        })

        return result
    } catch (error) {
        await recordBankEvent({
            userId: user.id,
            event: 'verification_completed',
            outcome: 'error',
            errorCode: toBankErrorPayload(error).code,
            durationMs: bankEventDuration(startedAt)
        })

        throw error
    }
})
