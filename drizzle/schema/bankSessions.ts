import {pgTable, uuid, varchar, timestamp, index, uniqueIndex} from 'drizzle-orm/pg-core'
import {relations} from 'drizzle-orm'
import {users} from './users'
import {bankConnections} from './bankConnections'
import {bankAccounts} from './bankAccounts'
import {bankSyncRuns} from './bankSyncRuns'

export type BankSessionStatus = 'AUTHORIZED' | 'EXPIRED' | 'REVOKED' | 'ERROR'

// Session de consentement PSD2 obtenue après le callback Enable Banking.
export const bankSessions = pgTable('bankSessions', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, {onDelete: 'cascade'}),
    connectionId: uuid('connectionId').notNull().references(() => bankConnections.id, {onDelete: 'cascade'}),
    externalSessionId: varchar('externalSessionId', {length: 255}).notNull(),
    aspspName: varchar('aspspName', {length: 255}).notNull(),
    aspspCountry: varchar('aspspCountry', {length: 2}).notNull(),
    accessValidUntil: timestamp('accessValidUntil', {withTimezone: true}).notNull(),
    status: varchar('status', {length: 32}).$type<BankSessionStatus>().notNull().default('AUTHORIZED'),
    lastSyncedAt: timestamp('lastSyncedAt', {withTimezone: true}),
    createdAt: timestamp('createdAt', {withTimezone: true}).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', {withTimezone: true}).notNull().defaultNow(),
}, (table) => {
    return [
        uniqueIndex('bank_sessions_connection_external_idx').on(table.connectionId, table.externalSessionId),
        index('bank_sessions_user_idx').on(table.userId),
        index('bank_sessions_connection_idx').on(table.connectionId),
        index('bank_sessions_user_valid_until_idx').on(table.userId, table.accessValidUntil),
    ]
})

export const bankSessionRelations = relations(bankSessions, ({one, many}) => ({
    user: one(users, {
        fields: [bankSessions.userId],
        references: [users.id],
    }),
    connection: one(bankConnections, {
        fields: [bankSessions.connectionId],
        references: [bankConnections.id],
    }),
    accounts: many(bankAccounts),
    syncRuns: many(bankSyncRuns),
}))

export type BankSession = typeof bankSessions.$inferSelect
export type NewBankSession = typeof bankSessions.$inferInsert
