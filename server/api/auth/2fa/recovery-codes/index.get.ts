import { countRemainingTwoFactorRecoveryCodes } from '#server/services/twoFactorRecovery.service'
import { requireAuth } from '#server/utils/auth'

export default defineEventHandler(async (event) => {
    const session = await requireAuth(event)
    const remaining = await countRemainingTwoFactorRecoveryCodes(session.id)

    return { remaining }
})
