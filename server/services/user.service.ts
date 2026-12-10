import { eq, inArray, sql } from "drizzle-orm";
import { db } from "#server/db";
import {
    accounts,
    assoAccountsCategories,
    assoBudgetCategories,
    assoTransactionsCategories,
    budgets,
    categories,
    recurrences,
    senderRecipient,
    transactions,
    users
} from "~~/drizzle/schema";
import { encryptText, decryptText } from "#server/utils/crypto";

export const getUserByEmail = async (email: string) => {
    return await db.query.users.findFirst({
        where: eq(users.email, email.trim().toLowerCase())
    });
}

/** Colonnes strictement nécessaires au contrôle de session (ne pas exposer au client). */
export const getUserSessionMeta = async (userId: string) => {
    return await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
            id: true,
            email: true,
            name: true,
            authProvider: true,
            twoFactorEnabled: true,
            deletedAt: true,
            sessionVersion: true
        }
    });
}

export const getUserById = async (userId: string) => {
    return await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
            id: true,
            email: true,
            name: true,
            authProvider: true,
            twoFactorEnabled: true,
            createdAt: true,
            updatedAt: true
        }
    });
}

/**
 * Supprime définitivement toutes les données de l'utilisateur.
 *
 * Toutes les références métier n'ont pas de cascade en base : la suppression
 * est donc explicite et ordonnée dans une transaction unique. Les tables
 * bancaires et les codes de secours 2FA partent avec `users`
 * (`onDelete: cascade`).
 *
 * Appeler `revokeBankAccessForUser` avant cette fonction pour révoquer le
 * consentement PSD2 auprès d'Enable Banking.
 */
export const deleteUserData = async (userId: string): Promise<void> => {
    await db.transaction(async (tx) => {
        const userAccounts = await tx.select({ id: accounts.id })
            .from(accounts)
            .where(eq(accounts.userId, userId))
        const userBudgets = await tx.select({ id: budgets.id })
            .from(budgets)
            .where(eq(budgets.userId, userId))
        const userTransactions = await tx.select({
            id: transactions.id,
            senderRecipientId: transactions.senderRecipientId
        })
            .from(transactions)
            .where(eq(transactions.userId, userId))

        const accountIds = userAccounts.map(account => account.id)
        const budgetIds = userBudgets.map(budget => budget.id)
        const transactionIds = userTransactions.map(transaction => transaction.id)
        const parentIds = [...transactionIds, ...budgetIds]
        const recipientIds = [...new Set(userTransactions
            .map(transaction => transaction.senderRecipientId)
            .filter((id): id is string => Boolean(id)))]

        // 1. Tables de liaison : aucune cascade en base.
        if (transactionIds.length) {
            await tx.delete(assoTransactionsCategories)
                .where(inArray(assoTransactionsCategories.transactionId, transactionIds))
        }
        if (budgetIds.length) {
            await tx.delete(assoBudgetCategories)
                .where(inArray(assoBudgetCategories.budgetId, budgetIds))
        }
        if (accountIds.length) {
            await tx.delete(assoAccountsCategories)
                .where(inArray(assoAccountsCategories.accountId, accountIds))
        }

        // 2. Récurrences : pas de clé étrangère, nettoyage explicite.
        if (parentIds.length) {
            await tx.delete(recurrences)
                .where(inArray(recurrences.parentId, parentIds))
        }

        // 3. Données métier : transactions avant comptes et tiers.
        await tx.delete(transactions).where(eq(transactions.userId, userId))
        await tx.delete(budgets).where(eq(budgets.userId, userId))

        // 4. Tiers après les transactions qui les référencent.
        if (recipientIds.length) {
            await tx.delete(senderRecipient)
                .where(inArray(senderRecipient.id, recipientIds))
        }
        if (accountIds.length) {
            await tx.delete(senderRecipient)
                .where(inArray(senderRecipient.accountId, accountIds))
        }

        // 5. Catégories, comptes, puis utilisateur (cascade bancaire et 2FA).
        await tx.delete(categories).where(eq(categories.userId, userId))
        await tx.delete(accounts).where(eq(accounts.userId, userId))
        await tx.delete(users).where(eq(users.id, userId))
    })
}

export const updateUserPassword = async (userId: string, newHashedPassword: string) => {
    const user = await getUserById(userId);
    if(user?.authProvider === 'local') {
        return db.update(users)
            .set({
                password: newHashedPassword,
                sessionVersion: sql`${users.sessionVersion} + 1`,
                updatedAt: new Date()
            })
            .where(eq(users.id, userId))
            .returning({ sessionVersion: users.sessionVersion });
    } else {
        throw new Error("Impossible de modifier le mot de passe pour un utilisateur avec un fournisseur d'authentification externe");
    }
}

/**
 * Remplace uniquement le hash de mot de passe (migration scrypt -> bcrypt).
 * Ne touche pas à sessionVersion : les sessions existantes restent valides.
 */
export const updateUserPasswordHash = async (userId: string, newHashedPassword: string) => {
    return db.update(users)
        .set({
            password: newHashedPassword,
            updatedAt: new Date()
        })
        .where(eq(users.id, userId))
        .returning({ id: users.id });
}

export const updateUserProfile = async (userId: string, name: string) => {
    return db.update(users)
        .set({
            name: name,
            updatedAt: new Date()
        })
        .where(eq(users.id, userId));
}

export const updateUserEmail = async (userId: string, email: string) => {
    const user = await getUserById(userId);
    if(user?.authProvider === 'local') {
        return db.update(users)
            .set({
                email: email.trim().toLowerCase(),
                sessionVersion: sql`${users.sessionVersion} + 1`,
                updatedAt: new Date()
            })
            .where(eq(users.id, userId))
            .returning({ sessionVersion: users.sessionVersion });
    } else {
        throw new Error("Impossible de modifier l'email pour un utilisateur avec un fournisseur d'authentification externe");
    }
}

export const updateUserTwoFactor = async (
    userId: string,
    twoFactorEnabled: boolean,
    twoFactorSecret: string | null
) => {
    return db.update(users)
        .set({
            twoFactorEnabled,
            twoFactorSecret: twoFactorSecret ? encryptText(twoFactorSecret) : null,
            sessionVersion: sql`${users.sessionVersion} + 1`,
            updatedAt: new Date()
        })
        .where(eq(users.id, userId))
        .returning({ sessionVersion: users.sessionVersion })
}

export const getUserTwoFactorSecret = async (userId: string) => {
    const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
            twoFactorSecret: true,
            twoFactorEnabled: true
        }
    })
    if (!user) return user
    return {
        ...user,
        twoFactorSecret: user.twoFactorSecret ? decryptText(user.twoFactorSecret) : null
    }
}

/**
 * Indique si la 2FA est active et si un secret est bien enregistré, sans
 * déchiffrer ce secret. Utilisé par l'endpoint de statut : une session en
 * attente de vérification doit pouvoir détecter une configuration cassée.
 */
export const getUserTwoFactorState = async (userId: string) => {
    const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
            twoFactorEnabled: true,
            twoFactorSecret: true
        }
    })

    return {
        enabled: Boolean(user?.twoFactorEnabled),
        hasSecret: Boolean(user?.twoFactorSecret)
    }
}

/**
 * Enregistre un secret TOTP en attente de confirmation.
 * Ne touche ni à twoFactorEnabled ni à sessionVersion : afficher le QR code
 * ne doit pas activer la 2FA ni invalider les autres sessions.
 */
export const savePendingTwoFactorSecret = async (userId: string, secret: string) => {
    return db.update(users)
        .set({
            twoFactorSecret: encryptText(secret),
            updatedAt: new Date()
        })
        .where(eq(users.id, userId))
        .returning({ id: users.id })
}
