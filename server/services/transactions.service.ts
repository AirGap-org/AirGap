import {and, desc, eq, inArray, isNull, or, sql} from 'drizzle-orm'
import {alias} from 'drizzle-orm/pg-core'
import {randomUUID} from 'node:crypto'
import {accounts, assoTransactionsCategories, categories, transactions} from "~~/drizzle/schema";
import type {TransactionType} from "~~/drizzle/schema";
import {db} from "#server/db";
import {transactionSignature, legacyTransactionSignature} from "#server/utils/signature";
import type {TransactionSource} from "~~/shared/transactions";

/**
 * Types et utilitaires
 */
type TransactionInsert = typeof transactions.$inferInsert;
type AssociationInsert = typeof assoTransactionsCategories.$inferInsert;
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ImportedTransaction = {
    date: Date | string;
    description?: string | null;
    amount: string | number;
    selectedCategoryId?: string | null;
    categoryName?: string | null;
    typeTransaction?: TransactionType;
    accountId?: string | null;
};

const resolveCategory = async (
    tx: DbTransaction,
    t: ImportedTransaction,
    typeValue: TransactionType,
    categoryMap: Map<string, string>,
    userId: string
): Promise<string | null> => {
    // L'appartenance de selectedCategoryId est déjà validée par import.post.
    if (t.selectedCategoryId) {
        return String(t.selectedCategoryId);
    }

    if (t.categoryName?.trim()) {
        const key = t.categoryName.toLowerCase().trim();
        if (categoryMap.has(key)) return categoryMap.get(key)!;

        const [newCat] = await tx.insert(categories).values({
            name: t.categoryName.trim(),
            typeTransaction: typeValue,
            userId,
            isDefault: false
        }).returning({id: categories.id});

        if (!newCat) {
            throw createError('Category cannot be created');
        }

        categoryMap.set(key, newCat.id);
        return newCat.id;
    }

    return t.selectedCategoryId ?? null;
};

/**
 * Fonctions de Service Exportées
 */

export const getTransactionById = async (transactionId: string, userId: string) => {
    const transferAccount = alias(accounts, 'transferAccount')

    const rows = await db.select({
        id: transactions.id,
        amount: transactions.amount,
        description: transactions.description,
        date: transactions.date,
        typeTransaction: transactions.typeTransaction,
        transferId: transactions.transferId,
        transferDirection: transactions.transferDirection,
        transferAccountId: transactions.transferAccountId,
        transferAccountName: transferAccount.accountName,
        accountId: transactions.accountId,
        accountName: accounts.accountName,
        devise: transactions.devise,
        categoryName: categories.name,
        categoryId: categories.id
    })
        .from(transactions)
        .leftJoin(accounts, eq(transactions.accountId, accounts.id))
        .leftJoin(transferAccount, eq(transactions.transferAccountId, transferAccount.id))
        .leftJoin(assoTransactionsCategories, eq(transactions.id, assoTransactionsCategories.transactionId))
        .leftJoin(categories, eq(assoTransactionsCategories.categoryId, categories.id))
        .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
        .limit(1);

    const row = rows[0];
    if (!row) return null;

    return {
        ...row,
        description: decryptText(row.description || ''),
        category: row.categoryName ? {id: row.categoryId, name: row.categoryName} : null
    };
}

export const deleteTransaction = async (transactionId: string, userId: string) => {
    return await db.transaction(async (tx) => {
        // Vérifier l'appartenance AVANT de toucher aux associations.
        const owned = await tx.select({ id: transactions.id, transferId: transactions.transferId })
            .from(transactions)
            .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
            .limit(1);

        if (!owned[0]) return undefined;

        // Un virement est composé de deux écritures : on supprime la paire.
        const targetIds = owned[0].transferId
            ? (await tx.select({ id: transactions.id })
                .from(transactions)
                .where(and(
                    eq(transactions.userId, userId),
                    eq(transactions.transferId, owned[0].transferId)
                )))
                .map((row) => row.id)
            : [transactionId];

        await tx.delete(assoTransactionsCategories)
            .where(inArray(assoTransactionsCategories.transactionId, targetIds));

        const [deleted] = await tx.delete(transactions)
            .where(and(
                eq(transactions.userId, userId),
                inArray(transactions.id, targetIds)
            ))
            .returning();

        return deleted;
    });
}

export const updateTransaction = async (
    transactionId: string,
    userId: string,
    updateData: Partial<TransactionInsert>,
    newCategoryId?: string | null
) => {
    const finalUpdateData = {...updateData};

    if (finalUpdateData.description) {
        finalUpdateData.description = encryptText(finalUpdateData.description);
    }

    return await db.transaction(async (tx) => {
        // Vérifier l'appartenance AVANT de modifier les associations.
        const owned = await tx.select({ id: transactions.id, transferId: transactions.transferId })
            .from(transactions)
            .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
            .limit(1);

        if (!owned[0]) return undefined;

        if (owned[0].transferId) {
            throw createError({
                statusCode: 400,
                message: 'Un virement ne peut pas être modifié. Supprimez-le puis recréez-le.'
            });
        }

        const [updated] = await tx.update(transactions)
            .set({...finalUpdateData, importSignature: null, updatedAt: new Date()})
            .where(and(
                eq(transactions.id, transactionId),
                eq(transactions.userId, userId)
            ))
            .returning();

        if (newCategoryId !== undefined) {
            await tx.delete(assoTransactionsCategories)
                .where(eq(assoTransactionsCategories.transactionId, transactionId));

            if (newCategoryId) {
                await tx.insert(assoTransactionsCategories)
                    .values({
                        transactionId,
                        categoryId: newCategoryId
                    });
            }
        }
        return updated;
    });
}

export type TransactionPagination = {
    limit?: number
    offset?: number
}

const transactionConditions = (
    userId: string,
    accountId?: string,
    source?: TransactionSource
) => {
    const conditions = [eq(transactions.userId, userId)]
    if (accountId) {
        conditions.push(eq(transactions.accountId, accountId))
    }
    if (source) {
        conditions.push(eq(transactions.source, source))
    }
    return conditions
}

export const getUserTransactions = async (
    userId: string,
    accountId?: string,
    pagination: TransactionPagination = {},
    source?: TransactionSource
) => {
    const conditions = transactionConditions(userId, accountId, source)
    const transferAccount = alias(accounts, 'transferAccount')

    const query = db.select({
        id: transactions.id,
        amount: transactions.amount,
        description: transactions.description,
        date: transactions.date,
        typeTransaction: transactions.typeTransaction,
        transferId: transactions.transferId,
        transferDirection: transactions.transferDirection,
        transferAccountId: transactions.transferAccountId,
        transferAccountName: transferAccount.accountName,
        accountId: transactions.accountId,
        accountName: accounts.accountName,
        source: transactions.source,
        categoryName: categories.name,
        categoryId: categories.id
    })
        .from(transactions)
        .leftJoin(accounts, eq(transactions.accountId, accounts.id))
        .leftJoin(transferAccount, eq(transactions.transferAccountId, transferAccount.id))
        .leftJoin(assoTransactionsCategories, eq(transactions.id, assoTransactionsCategories.transactionId))
        .leftJoin(categories, eq(assoTransactionsCategories.categoryId, categories.id))
        .where(and(...conditions))
        .orderBy(desc(transactions.date))

    if (pagination.limit !== undefined) {
        query.limit(pagination.limit).offset(pagination.offset ?? 0)
    }

    const rows = await query

    return rows.map(row => ({
        ...row,
        description: decryptText(row.description || ''),
        category: row.categoryName ? {id: row.categoryId, name: row.categoryName} : null
    }));
}

export const countUserTransactions = async (
    userId: string,
    accountId?: string,
    source?: TransactionSource
): Promise<number> => {
    const [row] = await db.select({count: sql<number>`count(*)::int`})
        .from(transactions)
        .where(and(...transactionConditions(userId, accountId, source)))

    return row?.count ?? 0
}

export type BulkTransactionUpdate =
    | { action: 'category'; categoryId: string | null }
    | { action: 'account'; accountId: string }
    | { action: 'type'; typeTransaction: TransactionType }

export const bulkUpdateTransactions = async (
    userId: string,
    ids: string[],
    update: BulkTransactionUpdate
) => {
    const uniqueIds = [...new Set(ids)]

    return await db.transaction(async (tx) => {
        const owned = await tx.select({ id: transactions.id, transferId: transactions.transferId })
            .from(transactions)
            .where(and(eq(transactions.userId, userId), inArray(transactions.id, uniqueIds)))

        if (owned.length !== uniqueIds.length) {
            throw createError({ statusCode: 404, message: 'Transaction introuvable' })
        }

        if (owned.some((row) => row.transferId)) {
            throw createError({
                statusCode: 400,
                message: 'Les virements ne peuvent pas être modifiés en masse.'
            })
        }

        const now = new Date()

        if (update.action === 'category') {
            await tx.delete(assoTransactionsCategories)
                .where(inArray(assoTransactionsCategories.transactionId, uniqueIds))

            if (update.categoryId) {
                await tx.insert(assoTransactionsCategories).values(
                    uniqueIds.map((transactionId) => ({
                        transactionId,
                        categoryId: update.categoryId as string,
                    }))
                )
            }
        } else if (update.action === 'account') {
            await tx.update(transactions)
                .set({ accountId: update.accountId, importSignature: null, updatedAt: now })
                .where(and(eq(transactions.userId, userId), inArray(transactions.id, uniqueIds)))
        } else {
            await tx.update(transactions)
                .set({ typeTransaction: update.typeTransaction, updatedAt: now })
                .where(and(eq(transactions.userId, userId), inArray(transactions.id, uniqueIds)))
        }

        return uniqueIds.length
    })
}

export const createTransaction = async (data: TransactionInsert, categoryId?: string | null) => {
    const encryptedData = {
        ...data,
        description: data.description ? encryptText(data.description) : ''
    };
    return await db.transaction(async (tx) => {
        const [newTx] = await tx.insert(transactions).values(encryptedData).returning();
        if (categoryId) {
            await tx.insert(assoTransactionsCategories).values({
                transactionId: newTx!.id,
                categoryId
            });
        }
        return newTx;
    });
}

export type TransferInput = {
    userId: string
    fromAccountId: string
    toAccountId: string
    amount: number
    date: Date
    description?: string | null
}

/**
 * Crée un virement entre deux comptes : deux écritures liées par le même
 * transferId, une sortie sur le compte d'origine et une entrée sur la
 * destination. Aucune catégorie n'est associée.
 */
export const createTransfer = async (data: TransferInput) => {
    const transferId = randomUUID();
    const amount = String(Math.abs(data.amount));
    const description = encryptText(data.description?.trim() || 'Virement');
    const now = new Date();

    const write = {
        userId: data.userId,
        typeTransaction: 'transfert' as const,
        transferId,
        description,
        devise: 'EUR',
        amount,
        recurrence: 'Aucune',
        startRecurrence: data.date,
        date: data.date,
        createdAt: now,
        updatedAt: now,
    };

    return await db.transaction(async (tx) => {
        const [outgoing, incoming] = await tx.insert(transactions).values([
            {
                ...write,
                accountId: data.fromAccountId,
                transferAccountId: data.toAccountId,
                transferDirection: 'out' as const,
            },
            {
                ...write,
                accountId: data.toAccountId,
                transferAccountId: data.fromAccountId,
                transferDirection: 'in' as const,
            },
        ]).returning();

        return {
            transferId,
            transfer: { outgoing, incoming },
        };
    });
}

export const importTransactionsBulk = async (userId: string, rawTransactions: ImportedTransaction[]) => {
    return await db.transaction(async (tx) => {
        const now = new Date();

        const categoryMap = new Map<string, string>((await tx.select({
            id: categories.id,
            name: categories.name
        }).from(categories).where(or(eq(categories.userId, userId), isNull(categories.userId))))
            .map(c => [c.name.toLowerCase().trim(), c.id]));

        const existingSignaturesRows = await tx.select({ signature: transactions.importSignature })
            .from(transactions)
            .where(eq(transactions.userId, userId));

        const existingSignatures = new Set(
            existingSignaturesRows
                .map(row => row.signature)
                .filter((signature): signature is string => Boolean(signature))
        );

        const importedSignatures = new Set<string>();
        const occurrences = new Map<string, number>();

        let importedCount = 0;

        const transactionsToInsert: TransactionInsert[] = [];
        const associatedCategories: (string | null)[] = [];

        for (const t of rawTransactions) {
            const signedAmount = Number(t.amount);
            const amount = Math.abs(signedAmount);
            const dateObj = new Date(t.date);
            const cleanDesc = t.description?.trim() || 'Import CSV';
            const accountId = t.accountId ?? null;

            const occurrenceKey = [
                dateObj.toISOString().slice(0, 10),
                String(signedAmount),
                cleanDesc.toLowerCase(),
                accountId ?? ''
            ].join('|');
            const occurrence = occurrences.get(occurrenceKey) ?? 0;
            occurrences.set(occurrenceKey, occurrence + 1);

            const signature = transactionSignature(dateObj, signedAmount, cleanDesc, { accountId, occurrence });

            if (
                existingSignatures.has(signature)
                || existingSignatures.has(legacyTransactionSignature(dateObj, signedAmount, cleanDesc))
                || importedSignatures.has(signature)
            ) {
                continue;
            }

            importedSignatures.add(signature)

            const typeValue: TransactionType = t.typeTransaction ?? (signedAmount >= 0 ? 'revenu' : 'depense');
            const matchedId = await resolveCategory(tx, t, typeValue, categoryMap, userId);

            transactionsToInsert.push({
                userId,
                accountId,
                description: encryptText(cleanDesc),
                amount: String(amount),
                date: dateObj,
                importSignature: signature,
                typeTransaction: typeValue as "depense" | "revenu" | "non_categorise",
                devise: 'EUR',
                recurrence: 'Aucune',
                startRecurrence: dateObj,
                updatedAt: now
            });
            associatedCategories.push(matchedId || categoryMap.get('non catégorisé') || null);
            importedCount++;
        }

        const BATCH_SIZE = 100;
        for (let i = 0; i < transactionsToInsert.length; i += BATCH_SIZE) {
            const txBatch = transactionsToInsert.slice(i, i + BATCH_SIZE);
            const catBatch = associatedCategories.slice(i, i + BATCH_SIZE);
            if (txBatch.length > 0) {
                const insertedRows = await tx.insert(transactions)
                    .values(txBatch)
                    .returning({id: transactions.id});

                const associationRows: AssociationInsert[] = [];
                insertedRows.forEach((row, index) => {
                    const catId = catBatch[index];
                    if (catId) {
                        associationRows.push({
                            transactionId: row.id,
                            categoryId: catId
                        });
                    }
                });
                if (associationRows.length > 0) {
                    await tx.insert(assoTransactionsCategories).values(associationRows);
                }
            }
        }
        return importedCount;
    });
};
