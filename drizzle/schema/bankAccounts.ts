import {pgTable, uuid, varchar, text, decimal, timestamp, index, uniqueIndex} from 'drizzle-orm/pg-core'
import {relations} from 'drizzle-orm'
import {users} from './users'
import {accounts} from './accounts'
import {bankConnections} from './bankConnections'
import {bankSessions} from './bankSessions'

export type BankAccountStatus = 'pending' | 'linked' | 'ignored' | 'expired' | 'error'

// Compte bancaire exposé par Enable Banking et son rattachement à un compte AirGap.
export const bankAccounts = pgTable('bankAccounts', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, {onDelete: 'cascade'}),
    connectionId: uuid('connectionId').notNull().references(() => bankConnections.id, {onDelete: 'cascade'}),
    // La session peut expirer ou être supprimée sans perdre le rattachement.
    bankSessionId: uuid('bankSessionId').references(() => bankSessions.id, {onDelete: 'set null'}),
    externalAccountUid: varchar('externalAccountUid', {length: 255}).notNull(),
    // Clé de déduplication stable fournie par Enable Banking (identification_hash).
    identificationHash: varchar('identificationHash', {length: 255}).notNull(),
    // IBAN chiffré via encryptText ; jamais indexé ni recherché en clair.
    iban: text('iban'),
    name: varchar('name', {length: 255}),
    currency: varchar('currency', {length: 3}),
    linkedAccountId: uuid('linkedAccountId').references(() => accounts.id, {onDelete: 'set null'}),
    syncFromDate: timestamp('syncFromDate', {withTimezone: true}),
    lastBalance: decimal('lastBalance', {precision: 15, scale: 3}),
    status: varchar('status', {length: 32}).$type<BankAccountStatus>().notNull().default('pending'),
    createdAt: timestamp('createdAt', {withTimezone: true}).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', {withTimezone: true}).notNull().defaultNow(),
}, (table) => {
    return [
        uniqueIndex('bank_accounts_connection_identification_idx').on(table.connectionId, table.identificationHash),
        index('bank_accounts_user_idx').on(table.userId),
        index('bank_accounts_linked_account_idx').on(table.linkedAccountId),
        index('bank_accounts_session_idx').on(table.bankSessionId),
    ]
})

export const bankAccountRelations = relations(bankAccounts, ({one}) => ({
    user: one(users, {
        fields: [bankAccounts.userId],
        references: [users.id],
    }),
    connection: one(bankConnections, {
        fields: [bankAccounts.connectionId],
        references: [bankConnections.id],
    }),
    bankSession: one(bankSessions, {
        fields: [bankAccounts.bankSessionId],
        references: [bankSessions.id],
    }),
    linkedAccount: one(accounts, {
        fields: [bankAccounts.linkedAccountId],
        references: [accounts.id],
    }),
}))

export type BankAccount = typeof bankAccounts.$inferSelect
export type NewBankAccount = typeof bankAccounts.$inferInsert
