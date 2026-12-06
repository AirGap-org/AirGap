import { countRemainingTwoFactorRecoveryCodes } from '#server/services/twoFactorRecovery.service'
import { getUserSessionMeta, getUserTwoFactorState } from '#server/services/user.service'
import { isSessionVersionValid, isUserActive } from '#server/utils/userStatus'

/**
 * État réel de la 2FA pour l'utilisateur connecté.
 *
 * Volontairement accessible aussi pendant la vérification 2FA (le middleware
 * auth exclut /api/auth) : la page de vérification peut ainsi détecter un
 * compte activé sans secret valide et afficher la procédure de récupération.
 */
export default defineEventHandler(async (event) => {
    const session = await getUserSession(event)

    if (!session?.user) {
        throw createError({
            statusCode: 401,
            message: 'Vous devez être connecté pour effectuer cette action'
        })
    }

    const dbUser = await getUserSessionMeta(session.user.id)

    if (
        !isUserActive(dbUser)
        || !isSessionVersionValid(session.user.sessionVersion, dbUser.sessionVersion)
    ) {
        await clearUserSession(event)
        throw createError({ statusCode: 401, message: 'Session invalide ou expirée' })
    }

    const state = await getUserTwoFactorState(session.user.id)

    // La 2FA a été désactivée entre-temps (réinitialisation administrateur) :
    // on nettoie le drapeau d'attente pour que la session puisse repartir.
    if (!state.enabled && session.secure?.twoFactorPending) {
        await setUserSession(event, {
            ...session,
            user: {
                ...session.user,
                twoFactorEnabled: false
            },
            secure: {
                ...session.secure,
                twoFactorPending: false
            }
        })
    }

    const remainingRecoveryCodes = state.enabled
        ? await countRemainingTwoFactorRecoveryCodes(session.user.id)
        : 0

    return {
        enabled: state.enabled,
        hasSecret: state.hasSecret,
        remainingRecoveryCodes
    }
})
