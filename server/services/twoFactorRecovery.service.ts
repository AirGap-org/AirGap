import { and, count, eq, isNull } from 'drizzle-orm'
import { db } from '#server/db'
import { twoFactorRecoveryCodes } from '~~/drizzle/schema'
import {
    formatRecoveryCode,
    generateRecoveryCode,
    hashOneTimeCode,
    normalizeRecoveryCode,
    RECOVERY_CODE_PATTERN,
} from '#server/utils/oneTimeCodes'

const RECOVERY_CODE_COUNT = 10

/**
 * Remplace tous les codes de secours par un nouveau jeu de 10 codes.
 * Les codes en clair ne sont renvoyés qu'une seule fois, à l'appelant.
 */
export const generateTwoFactorRecoveryCodes = async (userId: string): Promise<string[]> => {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => generateRecoveryCode())

    await db.transaction(async (tx) => {
        await tx.delete(twoFactorRecoveryCodes).where(eq(twoFactorRecoveryCodes.userId, userId))
        await tx.insert(twoFactorRecoveryCodes).values(codes.map(code => ({
            userId,
            codeHash: hashOneTimeCode(code),
        })))
    })

    return codes.map(formatRecoveryCode)
}

export const consumeTwoFactorRecoveryCode = async (userId: string, code: string): Promise<boolean> => {
    const normalized = normalizeRecoveryCode(code)

    if (!RECOVERY_CODE_PATTERN.test(normalized)) return false

    const [row] = await db.update(twoFactorRecoveryCodes)
        .set({ usedAt: new Date() })
        .where(and(
            eq(twoFactorRecoveryCodes.userId, userId),
            eq(twoFactorRecoveryCodes.codeHash, hashOneTimeCode(normalized)),
            isNull(twoFactorRecoveryCodes.usedAt),
        ))
        .returning({ id: twoFactorRecoveryCodes.id })

    return Boolean(row)
}

export const countRemainingTwoFactorRecoveryCodes = async (userId: string): Promise<number> => {
    const [row] = await db.select({ remaining: count() })
        .from(twoFactorRecoveryCodes)
        .where(and(
            eq(twoFactorRecoveryCodes.userId, userId),
            isNull(twoFactorRecoveryCodes.usedAt),
        ))

    return Number(row?.remaining ?? 0)
}

export const deleteTwoFactorRecoveryCodes = async (userId: string): Promise<void> => {
    await db.delete(twoFactorRecoveryCodes).where(eq(twoFactorRecoveryCodes.userId, userId))
}
