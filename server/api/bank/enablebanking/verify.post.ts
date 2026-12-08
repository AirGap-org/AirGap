import { getRequestHeader } from 'h3'
import { BANK_VERIFY_RATE_LIMIT } from '~~/shared/bank'
import { requireAuth } from '#server/utils/auth'
import { getClientIP } from '#server/utils/clientIP'
import { assertBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { enforceBankRateLimit } from '#server/utils/bankErrors'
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

    return await verifyBankConnection(user.id, {
        ip: ip === 'unknown' ? undefined : ip,
        userAgent
    }, {
        baseUrl: getBankApiBaseUrl()
    })
})
