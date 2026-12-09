import { z } from 'zod'
import {
    BANK_APP_ID_MAX_LENGTH,
    BANK_CREDENTIALS_RATE_LIMIT,
    BANK_ENVIRONMENTS,
    BANK_KEY_MODES,
    BANK_PRIVATE_KEY_MAX_BYTES
} from '~~/shared/bank'
import { requireAuth } from '#server/utils/auth'
import { assertBankSyncEnabled, getBankRedirectUrl } from '#server/utils/bankFeature'
import { enforceBankRateLimit, toBankErrorPayload, toBankHttpError } from '#server/utils/bankErrors'
import { readBankValidatedBody } from '#server/utils/bankValidation'
import { bankEventDuration, recordBankEvent } from '#server/utils/bankTelemetry'
import { saveBankCredentials, toPublicBankConnection } from '#server/services/bank/connection.service'

const schema = z.object({
    appId: z.string().trim().min(1, "L'App ID est requis").max(BANK_APP_ID_MAX_LENGTH).uuid('App ID invalide'),
    environment: z.enum(BANK_ENVIRONMENTS).default('SANDBOX'),
    mode: z.enum(BANK_KEY_MODES).default('assisted'),
    privateKeyPem: z.string()
        .refine(
            (value) => Buffer.byteLength(value, 'utf8') <= BANK_PRIVATE_KEY_MAX_BYTES,
            'La clé privée est trop volumineuse (32 Ko maximum)'
        )
        .optional()
        .nullable()
}).superRefine((data, ctx) => {
    if (data.mode === 'expert' && !data.privateKeyPem?.trim()) {
        ctx.addIssue({
            code: 'custom',
            path: ['privateKeyPem'],
            message: 'La clé privée est requise en mode expert'
        })
    }
})

export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    await enforceBankRateLimit(
        'bank-credentials',
        user.id,
        BANK_CREDENTIALS_RATE_LIMIT,
        event
    )

    const body = await readBankValidatedBody(event, schema)
    const redirectUrl = getBankRedirectUrl(event)
    const startedAt = Date.now()

    try {
        const result = await saveBankCredentials(user.id, {
            appId: body.appId,
            environment: body.environment,
            mode: body.mode,
            privateKeyPem: body.privateKeyPem,
            redirectUrl
        })

        await recordBankEvent({
            userId: user.id,
            connectionId: result.connection.id,
            event: 'credentials_saved',
            outcome: 'success',
            durationMs: bankEventDuration(startedAt)
        })

        return {
            success: true,
            mode: body.mode,
            connection: toPublicBankConnection(result.connection),
            // Certificat public uniquement, jamais la clé privée.
            certificatePem: result.certificatePem ?? null
        }
    } catch (error) {
        await recordBankEvent({
            userId: user.id,
            event: 'credentials_saved',
            outcome: 'error',
            errorCode: toBankErrorPayload(error).code,
            durationMs: bankEventDuration(startedAt)
        })

        throw toBankHttpError(error)
    }
})
