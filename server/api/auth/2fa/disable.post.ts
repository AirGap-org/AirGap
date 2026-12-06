import { z } from 'zod'
import { verifyTOTP } from '@oslojs/otp'
import { decodeBase32 } from '@oslojs/encoding'
import { getUserTwoFactorSecret } from '#server/services/user.service'
import { checkRateLimit, consumeRateLimitAttempt, resetRateLimit } from '#server/utils/rateLimit'
import { updateUserSession } from '#server/utils/auth'
import {
    consumeTwoFactorRecoveryCode,
    disableTwoFactor
} from '#server/services/twoFactorRecovery.service'

const schema = z.object({
    code: z.string().length(6).optional(),
    recoveryCode: z.string().min(1).max(32).optional(),
}).refine(data => Boolean(data.code) !== Boolean(data.recoveryCode), {
    message: 'Fournissez soit un code TOTP, soit un code de secours',
})

export default defineEventHandler(async (event) => {
    const session = await requireAuth(event)
    const result = await readValidatedBody(event, body => schema.safeParse(body))

    if (!result.success) {
        throw createError({ statusCode: 400, message: result.error.issues[0]?.message ?? 'Code invalide' })
    }

    const user = await getUserTwoFactorSecret(session.id)

    if (!user?.twoFactorEnabled || !user?.twoFactorSecret) {
        throw createError({ statusCode: 400, message: '2FA non activée' })
    }

    const isRecoveryCode = Boolean(result.data.recoveryCode)
    const scope = isRecoveryCode ? '2fa-disable-recovery' : '2fa-disable'

    const rl = await checkRateLimit(scope, session.id)
    if (!rl.allowed) {
        throw createError({ statusCode: 429, message: `Trop de tentatives. Réessayez dans ${rl.retryAfterSec}s.` })
    }

    const isValid = isRecoveryCode
        ? await consumeTwoFactorRecoveryCode(session.id, result.data.recoveryCode!)
        : verifyTOTP(decodeBase32(user.twoFactorSecret), 30, 6, result.data.code!)

    if (!isValid) {
        const attempt = await consumeRateLimitAttempt(scope, session.id)
        if (!attempt.allowed) {
            throw createError({ statusCode: 429, message: `Trop de tentatives. Compte verrouillé ${attempt.retryAfterSec}s.` })
        }
        throw createError({ statusCode: 400, message: `Code incorrect. ${attempt.remaining} tentative(s) restante(s).` })
    }

    await resetRateLimit('2fa-disable', session.id)
    await resetRateLimit('2fa-disable-recovery', session.id)

    // Désactivation + suppression des codes de secours dans une transaction.
    const updated = await disableTwoFactor(session.id)

    await updateUserSession(event, {
        twoFactorEnabled: false,
        ...(updated ? { sessionVersion: updated.sessionVersion } : {})
    })

    return { success: true }
})
