import { getRequestHeader } from 'h3'
import { BANK_CONNECT_RATE_LIMIT } from '~~/shared/bank'
import { requireAuth } from '#server/utils/auth'
import { getClientIP } from '#server/utils/clientIP'
import { assertBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { enforceBankRateLimit, toBankHttpError } from '#server/utils/bankErrors'
import { reconnectBankAuthorization } from '#server/services/bank/consent.service'

/**
 * Relance le consentement PSD2 sur une connexion existante.
 *
 * Utilisé quand le consentement approche de l'expiration ou a expiré : la
 * banque et le rattachement des comptes sont conservés, aucun doublon n'est
 * créé au retour du callback.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    const user = await requireAuth(event)

    await enforceBankRateLimit(
        'bank-reconnect',
        user.id,
        BANK_CONNECT_RATE_LIMIT,
        event
    )

    const ip = getClientIP(event)

    const result = await reconnectBankAuthorization(user.id, {
        psu: {
            ip: ip === 'unknown' ? undefined : ip,
            userAgent: getRequestHeader(event, 'user-agent')?.slice(0, 512)
        }
    }, {
        baseUrl: getBankApiBaseUrl()
    }).catch((error) => {
        throw toBankHttpError(error)
    })

    return {
        success: true,
        url: result.url,
        expiresAt: result.expiresAt
    }
})
