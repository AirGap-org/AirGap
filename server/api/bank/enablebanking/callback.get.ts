import { getQuery, getRequestHeader, sendRedirect, setResponseHeader } from 'h3'
import { requireAuth } from '#server/utils/auth'
import { getClientIP } from '#server/utils/clientIP'
import {
    assertBankSyncEnabled,
    getBankApiBaseUrl,
    redirectBankUi
} from '#server/utils/bankFeature'
import { toBankErrorPayload } from '#server/utils/bankErrors'
import { completeBankAuthorization } from '#server/services/bank/consent.service'

/**
 * Callback PSD2 Enable Banking.
 *
 * Cette route est une navigation navigateur : elle ne renvoie jamais de JSON
 * d'erreur brut. Toute issue est traduite en redirection vers le wizard, avec
 * un code stable et sans jamais réexposer `code` ou `state` dans l'URL.
 */
export default defineEventHandler(async (event) => {
    assertBankSyncEnabled()
    setResponseHeader(event, 'Cache-Control', 'no-store')

    let userId: string
    try {
        const user = await requireAuth(event)
        userId = user.id
    } catch {
        const session = await getUserSession(event).catch(() => null)

        if (session?.secure?.twoFactorPending) {
            return sendRedirect(event, '/auth/2fa', 302)
        }

        return sendRedirect(event, '/login?error=session', 302)
    }

    const query = getQuery(event)
    const ip = getClientIP(event)

    try {
        const result = await completeBankAuthorization(userId, {
            state: query.state,
            code: query.code,
            error: query.error,
            errorDescription: query.error_description,
            psu: {
                ip: ip === 'unknown' ? undefined : ip,
                userAgent: getRequestHeader(event, 'user-agent')?.slice(0, 512)
            }
        }, {
            baseUrl: getBankApiBaseUrl()
        })

        if (result.accountsCount === 0) {
            return redirectBankUi(event, { step: 'bank', error: 'EB_NO_ACCOUNTS' })
        }

        return redirectBankUi(event, { step: 'mapping' })
    } catch (error) {
        const payload = toBankErrorPayload(error)

        // Le code métier suffit au diagnostic : ni state ni code bancaire en log.
        console.warn('[bank] callback refusé', payload.code)

        return redirectBankUi(event, { step: 'bank', error: payload.code })
    }
})
