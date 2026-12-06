import {pgTable, uuid, timestamp, numeric, varchar, text, index, uniqueIndex} from 'drizzle-orm/pg-core';
import {accounts} from './accounts';
import {relations} from "drizzle-orm";
import {senderRecipient} from "./senderRecipient";
import {typeTransactionEnum, transferDirectionEnum} from "./typeTransactions";
import {assoTransactionsCategories} from "./assoTransactionsCategories";
import {users} from "./users";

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
    createdAt: timestamp('createdAt').notNull().defaultNow(),
    updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => {
    return [
        index('transactions_user_date_idx').on(table.userId, table.date),
        index('transactions_user_type_idx').on(table.userId, table.typeTransaction),
        index('transactions_account_idx').on(table.accountId),
        index('transactions_transfer_idx').on(table.transferId),
        uniqueIndex('transactions_user_signature_idx').on(table.userId, table.importSignature),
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
