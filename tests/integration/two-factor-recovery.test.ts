import { beforeEach, describe, expect, it } from 'vitest'
import {
    consumeTwoFactorRecoveryCode,
    countRemainingTwoFactorRecoveryCodes,
    disableTwoFactor,
    enableTwoFactorWithRecoveryCodes,
    generateTwoFactorRecoveryCodes,
} from '#server/services/twoFactorRecovery.service'
import { getUserTwoFactorSecret } from '#server/services/user.service'
import { createUser, resetDb } from '../helpers/db'

describe('codes de secours 2FA', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('génère 10 codes et les consomme une seule fois', async () => {
        const user = await createUser()
        const codes = await generateTwoFactorRecoveryCodes(user.id)

        expect(codes).toHaveLength(10)
        expect(new Set(codes).size).toBe(10)
        expect(await countRemainingTwoFactorRecoveryCodes(user.id)).toBe(10)

        const first = codes[0]!
        expect(await consumeTwoFactorRecoveryCode(user.id, first.toLowerCase())).toBe(true)
        expect(await consumeTwoFactorRecoveryCode(user.id, first)).toBe(false)
        expect(await countRemainingTwoFactorRecoveryCodes(user.id)).toBe(9)
    })

    it('refuse un code mal formé', async () => {
        const user = await createUser()
        await generateTwoFactorRecoveryCodes(user.id)

        expect(await consumeTwoFactorRecoveryCode(user.id, 'trop-court')).toBe(false)
        expect(await consumeTwoFactorRecoveryCode(user.id, '0000-0000-0000')).toBe(false)
    })

    it('invalide les anciens codes lors d’une régénération', async () => {
        const user = await createUser()
        const firstBatch = await generateTwoFactorRecoveryCodes(user.id)
        const secondBatch = await generateTwoFactorRecoveryCodes(user.id)

        expect(await countRemainingTwoFactorRecoveryCodes(user.id)).toBe(10)
        expect(await consumeTwoFactorRecoveryCode(user.id, firstBatch[0]!)).toBe(false)
        expect(await consumeTwoFactorRecoveryCode(user.id, secondBatch[0]!)).toBe(true)
    })

    it('active la 2FA et les codes de secours dans une seule opération', async () => {
        const user = await createUser()
        const secret = 'JBSWY3DPEHPK3PXP'

        const result = await enableTwoFactorWithRecoveryCodes(user.id, secret)

        expect(result.recoveryCodes).toHaveLength(10)
        expect(result.sessionVersion).toBe(user.sessionVersion + 1)
        expect(await countRemainingTwoFactorRecoveryCodes(user.id)).toBe(10)

        const state = await getUserTwoFactorSecret(user.id)
        expect(state?.twoFactorEnabled).toBe(true)
        expect(state?.twoFactorSecret).toBe(secret)

        const disabled = await disableTwoFactor(user.id)
        expect(disabled?.sessionVersion).toBe(result.sessionVersion + 1)
        expect(await countRemainingTwoFactorRecoveryCodes(user.id)).toBe(0)

        const after = await getUserTwoFactorSecret(user.id)
        expect(after?.twoFactorEnabled).toBe(false)
        expect(after?.twoFactorSecret).toBeNull()
    })
})
