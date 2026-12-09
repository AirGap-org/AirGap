import { z } from 'zod'
import { getRequestHeader } from 'h3'
import { BANK_CONNECT_RATE_LIMIT } from '~~/shared/bank'
import { requireAuth } from '#server/utils/auth'
import { getClientIP } from '#server/utils/clientIP'
import { assertBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { enforceBankRateLimit, toBankErrorPayload, toBankHttpError } from '#server/utils/bankErrors'
import { readBankValidatedBody } from '#server/utils/bankValidation'
import { bankEventDuration, recordBankEvent } from '#server/utils/bankTelemetry'
import { startBankAuthorization } from '#server/services/bank/consent.service'

const schema = z.object({
    aspspName: z.string().trim().min(1, 'La banque est requise').max(255),
    aspspCountry: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Pays invalide'),
    psuType: z.enum(['personal', 'business']).default('personal')
})

export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    await enforceBankRateLimit(
        'bank-connect',
        user.id,
        BANK_CONNECT_RATE_LIMIT,
        event
    )

    const body = await readBankValidatedBody(event, schema)
    const ip = getClientIP(event)
    const startedAt = Date.now()

    try {
        const result = await startBankAuthorization(user.id, {
            aspspName: body.aspspName,
            aspspCountry: body.aspspCountry,
            psuType: body.psuType,
            psu: {
                ip: ip === 'unknown' ? undefined : ip,
                userAgent: getRequestHeader(event, 'user-agent')?.slice(0, 512)
            }
        }, {
            baseUrl: getBankApiBaseUrl()
        })

        await recordBankEvent({
            userId: user.id,
            event: 'consent_started',
            outcome: 'success',
            durationMs: bankEventDuration(startedAt)
        })

        // L'URL est ouverte dans le même onglet par l'UI, jamais dans une popup.
        return {
            success: true,
            url: result.url,
            expiresAt: result.expiresAt
        }
    } catch (error) {
        await recordBankEvent({
            userId: user.id,
            event: 'consent_started',
            outcome: 'error',
            errorCode: toBankErrorPayload(error).code,
            durationMs: bankEventDuration(startedAt)
        })

        throw toBankHttpError(error)
    }
})
