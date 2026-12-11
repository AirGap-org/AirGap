import { z } from 'zod'
import { getRequestHeader, setResponseHeader } from 'h3'
import { requireAuth } from '#server/utils/auth'
import { getClientIP } from '#server/utils/clientIP'
import {
    assertBankSyncEnabled,
    getBankApiBaseUrl
} from '#server/utils/bankFeature'
import { bankError, toBankErrorPayload } from '#server/utils/bankErrors'
import { bankEventDuration, recordBankEvent } from '#server/utils/bankTelemetry'
import { syncBankAccounts } from '#server/services/bank/sync.service'
import { BANK_HISTORY_DAYS, BANK_SYNC_TRIGGERS, type BankHistoryDays } from '~~/shared/bank'

const mappingSchema = z.object({
    bankAccountId: z.uuid(),
    airgapAccountId: z.uuid().nullish(),
    ignore: z.boolean().optional()
})

const bodySchema = z.object({
    mode: z.enum(BANK_SYNC_TRIGGERS).optional(),
    bankAccountIds: z.array(z.uuid()).max(100).optional(),
    mapping: z.array(mappingSchema).max(100).optional(),
    historyDays: z.number().int()
        .refine((value) => (BANK_HISTORY_DAYS as readonly number[]).includes(value), {
            message: 'Historique invalide'
        })
        .optional(),
    sinceLastTransaction: z.boolean().optional()
}).strict()

/**
 * Lance une synchronisation bancaire.
 *
 * `mode: "auto"` est utilisé à l'ouverture de l'application : le service
 * applique l'intervalle minimal de 6 h et renvoie `skipped` si nécessaire.
 * Le quota de 4 synchronisations par jour ne concerne que le mode manuel.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    const rawBody = await readBody(event).catch(() => undefined)
    const parsed = bodySchema.safeParse(rawBody ?? {})

    if (!parsed.success) {
        throw bankError('BANK_INVALID_INPUT')
    }

    const ip = getClientIP(event)
    const startedAt = Date.now()
    // Une synchro automatique (ouverture de l'app) ne doit pas gonfler l'étape
    // `sync_completed` du funnel produit.
    const trackFunnel = parsed.data.mode !== 'auto'

    try {
        const result = await syncBankAccounts(user.id, {
            ...parsed.data,
            historyDays: parsed.data.historyDays as BankHistoryDays | undefined
        }, {
            baseUrl: getBankApiBaseUrl(),
            psu: {
                ip: ip === 'unknown' ? undefined : ip,
                userAgent: getRequestHeader(event, 'user-agent')?.slice(0, 512)
            }
        })

        if (trackFunnel) {
            await recordBankEvent({
                userId: user.id,
                event: 'sync_completed',
                step: 'mapping',
                outcome: result.status === 'success'
                    ? 'success'
                    : result.status === 'skipped' ? 'info' : 'error',
                errorCode: result.errorCode ?? null,
                durationMs: bankEventDuration(startedAt)
            })
        }

        if (result.retryAfterSeconds !== undefined) {
            setResponseHeader(event, 'Retry-After', result.retryAfterSeconds)
        }

        return {
            success: result.status === 'success' || result.status === 'skipped',
            ...result
        }
    } catch (error) {
        const payload = error as { data?: { retryAfterSeconds?: number } }

        if (trackFunnel) {
            await recordBankEvent({
                userId: user.id,
                event: 'sync_completed',
                step: 'mapping',
                outcome: 'error',
                errorCode: toBankErrorPayload(error).code,
                durationMs: bankEventDuration(startedAt)
            })
        }

        if (payload.data?.retryAfterSeconds !== undefined) {
            setResponseHeader(event, 'Retry-After', payload.data.retryAfterSeconds)
        }

        throw error
    }
})
