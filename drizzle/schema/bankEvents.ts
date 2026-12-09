import { pgTable, uuid, varchar, integer, timestamp, index } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { users } from './users'
import { bankConnections } from './bankConnections'

export type BankEventOutcome = 'info' | 'success' | 'error'

/**
 * Télémétrie produit de la connexion bancaire.
 *
 * Aucune donnée bancaire ou personnelle : uniquement l'étape, l'issue, la
 * durée et un code d'erreur stable. `userId` sert au calcul du funnel et à la
 * suppression en cascade ; `connectionId` est remis à null à la déconnexion
 * pour conserver l'historique agrégé.
 */
export const bankEvents = pgTable('bankEvents', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, { onDelete: 'cascade' }),
    connectionId: uuid('connectionId').references(() => bankConnections.id, { onDelete: 'set null' }),
    event: varchar('event', { length: 64 }).notNull(),
    step: varchar('step', { length: 32 }),
    outcome: varchar('outcome', { length: 16 }).$type<BankEventOutcome>().notNull().default('info'),
    errorCode: varchar('errorCode', { length: 64 }),
    durationMs: integer('durationMs'),
    createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
}, (table) => {
    return [
        index('bank_events_user_created_idx').on(table.userId, table.createdAt),
        index('bank_events_event_created_idx').on(table.event, table.createdAt),
        index('bank_events_connection_idx').on(table.connectionId),
    ]
})

export const bankEventRelations = relations(bankEvents, ({ one }) => ({
    user: one(users, {
        fields: [bankEvents.userId],
        references: [users.id],
    }),
    connection: one(bankConnections, {
        fields: [bankEvents.connectionId],
        references: [bankConnections.id],
    }),
}))

export type BankEvent = typeof bankEvents.$inferSelect
export type NewBankEvent = typeof bankEvents.$inferInsert
