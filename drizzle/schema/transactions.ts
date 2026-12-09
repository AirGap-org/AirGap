import {pgTable, uuid, timestamp, numeric, varchar, text, index, uniqueIndex} from 'drizzle-orm/pg-core';
import {accounts} from './accounts';
import {relations, sql} from "drizzle-orm";
import {senderRecipient} from "./senderRecipient";
import {typeTransactionEnum, transferDirectionEnum} from "./typeTransactions";
import {assoTransactionsCategories} from "./assoTransactionsCategories";
import {users} from "./users";
import {bankSyncRuns} from "./bankSyncRuns";

// Table Transactions
export const transactions = pgTable('transactions', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id).notNull(),
    accountId: uuid('accountId').references(() => accounts.id),
    senderRecipientId: uuid('senderRecipientId').references(() => senderRecipient.id),
    typeTransaction: typeTransactionEnum().notNull(),
    // Virement entre deux comptes : les deux écritures partagent le même transferId.
    transferId: uuid('transferId'),
    transferDirection: transferDirectionEnum('transferDirection'),
    // Compte d'en face (destination pour une sortie, origine pour une entrée).
    transferAccountId: uuid('transferAccountId').references(() => accounts.id),
    description: text('description').notNull(),
    devise: varchar('devise', { length: 3 }).notNull(),
    amount: numeric('amount').notNull(),
    recurrence: varchar('recurrence').notNull(),
    startRecurrence: timestamp('startRecurrence').notNull(),
    endRecurrence: timestamp('endRecurrence'),
    date: timestamp('date').notNull().defaultNow(),
    importSignature: varchar('import_signature', { length: 64 }),
    // Origine de l'écriture : 'manual' (saisie/import CSV) ou 'enablebanking'.
    source: varchar('source', {length: 16}).notNull().default('manual'),
    // Identifiant externe stable (entry_reference / transaction_id) pour la déduplication.
    externalId: varchar('externalId', {length: 128}),
    // Lot d'import Enable Banking, utilisé pour annuler une synchronisation ciblée.
    syncRunId: uuid('syncRunId').references(() => bankSyncRuns.id, {onDelete: 'set null'}),
    createdAt: timestamp('createdAt').notNull().defaultNow(),
    updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => {
    return [
        index('transactions_user_date_idx').on(table.userId, table.date),
        index('transactions_user_type_idx').on(table.userId, table.typeTransaction),
        index('transactions_account_idx').on(table.accountId),
        index('transactions_transfer_idx').on(table.transferId),
        index('transactions_user_sync_run_idx').on(table.userId, table.syncRunId),
        uniqueIndex('transactions_user_signature_idx').on(table.userId, table.importSignature),
        // Les écritures manuelles gardent externalId NULL : l'unicité ne s'applique
        // qu'aux identifiants externes réellement fournis par la banque.
        uniqueIndex('transactions_user_source_external_idx')
            .on(table.userId, table.source, table.externalId)
            .where(sql`${table.externalId} IS NOT NULL`),
    ];
});

export const transactionRelations = relations(transactions, ({ one, many }) => ({
    user: one(users, {
        fields: [transactions.userId],
        references: [users.id]
    }),

    account: one(accounts, {
        fields: [transactions.accountId],
        references: [accounts.id]
    }),

    senderRecipient: one(senderRecipient, {
        fields: [transactions.senderRecipientId],
        references: [senderRecipient.id]
    }),

    categories: many(assoTransactionsCategories),
}));
