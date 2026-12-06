import { z } from 'zod'
import { verifyTOTP } from '@oslojs/otp'
import { decodeBase32 } from '@oslojs/encoding'
import { getUserSessionMeta, getUserTwoFactorSecret } from '#server/services/user.service'
import { consumeTwoFactorRecoveryCode } from '#server/services/twoFactorRecovery.service'
import { isSessionVersionValid, isUserActive } from '#server/utils/userStatus'
import { checkRateLimit, consumeRateLimitAttempt, resetRateLimit } from '#server/utils/rateLimit'
import { requirePendingTwoFactor } from '#server/utils/auth'

const schema = z.object({
    code: z.string().length(6).optional(),
    recoveryCode: z.string().min(1).max(32).optional(),
}).refine(data => Boolean(data.code) !== Boolean(data.recoveryCode), {
    message: 'Fournissez soit un code TOTP, soit un code de secours',
})

export default defineEventHandler(async (event) => {
    const session = await requirePendingTwoFactor(event)

    // Le compte a pu être supprimé, la 2FA désactivée ou le mot de passe changé
    // depuis l'émission du cookie de session en attente.
    const dbUser = await getUserSessionMeta(session.user.id)

    if (
        !isUserActive(dbUser)
        || !dbUser.twoFactorEnabled
        || !isSessionVersionValid(session.user.sessionVersion, dbUser.sessionVersion)
    ) {
        await clearUserSession(event)
        throw createError({ statusCode: 401, message: 'Session invalide ou expirée' })
    }

    const result = await readValidatedBody(event, body => schema.safeParse(body))
    if (!result.success) {
        throw createError({ statusCode: 400, message: 'Code invalide' })
    }

    const user = await getUserTwoFactorSecret(session.user.id)

    if (!user?.twoFactorSecret) {
        throw createError({
            statusCode: 409,
            message: 'La 2FA est activée sur ce compte mais aucun secret valide n’est configuré. '
                + 'Contactez l’administrateur de l’instance : la procédure de réinitialisation est décrite dans la documentation.'
        })
    }

    const isRecoveryCode = Boolean(result.data.recoveryCode)
    const scope = isRecoveryCode ? '2fa-recovery' : '2fa'

    // Protection contre le brute-force du code TOTP ou du code de secours.
    const rl = await checkRateLimit(scope, session.user.id)
    if (!rl.allowed) {
        throw createError({ statusCode: 429, message: `Trop de tentatives. Réessayez dans ${rl.retryAfterSec}s.` })
    }

    const isValid = isRecoveryCode
        ? await consumeTwoFactorRecoveryCode(session.user.id, result.data.recoveryCode!)
        : verifyTOTP(decodeBase32(user.twoFactorSecret), 30, 6, result.data.code!)

    if (!isValid) {
        const attempt = await consumeRateLimitAttempt(scope, session.user.id)
        if (!attempt.allowed) {
            throw createError({ statusCode: 429, message: `Trop de tentatives. Compte verrouillé ${attempt.retryAfterSec}s.` })
        }
        throw createError({
            statusCode: 400,
            message: isRecoveryCode
                ? `Code de secours incorrect ou déjà utilisé. ${attempt.remaining} tentative(s) restante(s).`
                : `Code incorrect. ${attempt.remaining} tentative(s) restante(s).`
        })
    }

    await resetRateLimit('2fa', session.user.id)
    await resetRateLimit('2fa-recovery', session.user.id)

    await setUserSession(event, {
        user: {
            ...session.user,
            sessionVersion: dbUser.sessionVersion
        },
        secure: { twoFactorPending: false },
        loggedInAt: new Date()
    })

    return { success: true, usedRecoveryCode: isRecoveryCode }
})
