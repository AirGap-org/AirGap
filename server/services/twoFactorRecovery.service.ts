import { and, count, eq, isNull, sql } from 'drizzle-orm'
import { db } from '#server/db'
import { twoFactorRecoveryCodes, users } from '~~/drizzle/schema'
import { encryptText } from '#server/utils/crypto'
import {
    formatRecoveryCode,
    generateRecoveryCode,
    hashOneTimeCode,
    normalizeRecoveryCode,
    RECOVERY_CODE_PATTERN,
} from '#server/utils/oneTimeCodes'

const RECOVERY_CODE_COUNT = 10

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const buildRecoveryCodes = (): string[] =>
    Array.from({ length: RECOVERY_CODE_COUNT }, () => generateRecoveryCode())

const replaceRecoveryCodes = async (
    tx: DbTransaction,
    userId: string,
    codes: string[],
): Promise<void> => {
    await tx.delete(twoFactorRecoveryCodes).where(eq(twoFactorRecoveryCodes.userId, userId))

    if (codes.length === 0) return

    await tx.insert(twoFactorRecoveryCodes).values(codes.map(code => ({
        userId,
        codeHash: hashOneTimeCode(code),
    })))
}

/**
 * Remplace tous les codes de secours par un nouveau jeu de 10 codes.
 * Les codes en clair ne sont renvoyés qu'une seule fois, à l'appelant.
 */
export const generateTwoFactorRecoveryCodes = async (userId: string): Promise<string[]> => {
    const codes = buildRecoveryCodes()

    await db.transaction(async (tx) => {
        await replaceRecoveryCodes(tx, userId, codes)
    })

    return codes.map(formatRecoveryCode)
}

/**
 * Active la 2FA et enregistre les codes de secours dans la même transaction.
 * Si l'insertion des codes échoue (migration manquante, base indisponible),
 * la 2FA reste désactivée : aucun compte à moitié configuré.
 */
export const enableTwoFactorWithRecoveryCodes = async (userId: string, secret: string) => {
    const codes = buildRecoveryCodes()

    const [updated] = await db.transaction(async (tx) => {
        const result = await tx.update(users)
            .set({
                twoFactorEnabled: true,
                twoFactorSecret: encryptText(secret),
                sessionVersion: sql`${users.sessionVersion} + 1`,
                updatedAt: new Date()
            })
            .where(eq(users.id, userId))
            .returning({ sessionVersion: users.sessionVersion })

        await replaceRecoveryCodes(tx, userId, codes)

        return result
    })

    if (!updated) {
        throw createError({ statusCode: 404, message: 'Utilisateur introuvable' })
    }

    return {
        sessionVersion: updated.sessionVersion,
        recoveryCodes: codes.map(formatRecoveryCode)
    }
}

/**
 * Désactive la 2FA et supprime les codes de secours dans la même transaction.
 */
export const disableTwoFactor = async (userId: string) => {
    const [updated] = await db.transaction(async (tx) => {
        const result = await tx.update(users)
            .set({
                twoFactorEnabled: false,
                twoFactorSecret: null,
                sessionVersion: sql`${users.sessionVersion} + 1`,
                updatedAt: new Date()
            })
            .where(eq(users.id, userId))
            .returning({ sessionVersion: users.sessionVersion })

        await replaceRecoveryCodes(tx, userId, [])

        return result
    })

    return updated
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
