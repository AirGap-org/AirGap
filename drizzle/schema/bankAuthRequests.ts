import {pgTable, uuid, varchar, timestamp, index, uniqueIndex} from 'drizzle-orm/pg-core'
import {relations} from 'drizzle-orm'
import {users} from './users'
import {bankConnections} from './bankConnections'

// Demande d'autorisation PSD2 en cours. Le state est stocké haché, à usage unique.
export const bankAuthRequests = pgTable('bankAuthRequests', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, {onDelete: 'cascade'}),
    connectionId: uuid('connectionId').notNull().references(() => bankConnections.id, {onDelete: 'cascade'}),
    // SHA-256 hexadécimal du state (64 caractères).
    stateHash: varchar('stateHash', {length: 64}).notNull(),
    aspspName: varchar('aspspName', {length: 255}).notNull(),
    aspspCountry: varchar('aspspCountry', {length: 2}).notNull(),
    expiresAt: timestamp('expiresAt', {withTimezone: true}).notNull(),
    consumedAt: timestamp('consumedAt', {withTimezone: true}),
    createdAt: timestamp('createdAt', {withTimezone: true}).notNull().defaultNow(),
}, (table) => {
    return [
        uniqueIndex('bank_auth_requests_state_hash_idx').on(table.stateHash),
        index('bank_auth_requests_user_idx').on(table.userId),
        index('bank_auth_requests_connection_idx').on(table.connectionId),
        index('bank_auth_requests_expires_idx').on(table.expiresAt),
    ]
})

export const bankAuthRequestRelations = relations(bankAuthRequests, ({one}) => ({
    user: one(users, {
        fields: [bankAuthRequests.userId],
        references: [users.id],
    }),
    connection: one(bankConnections, {
        fields: [bankAuthRequests.connectionId],
        references: [bankConnections.id],
    }),
}))

export type BankAuthRequest = typeof bankAuthRequests.$inferSelect
export type NewBankAuthRequest = typeof bankAuthRequests.$inferInsert
