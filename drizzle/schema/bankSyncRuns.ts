import {pgTable, uuid, varchar, integer, timestamp, index, uniqueIndex} from 'drizzle-orm/pg-core'
import {relations, sql} from 'drizzle-orm'
import {users} from './users'
import {bankConnections} from './bankConnections'
import {bankSessions} from './bankSessions'

export type BankSyncRunStatus = 'running' | 'success' | 'partial' | 'failed' | 'cancelled'
export type BankSyncTrigger = 'manual' | 'auto'

// Trace d'une synchronisation, y compris les échecs partiels par compte.
export const bankSyncRuns = pgTable('bankSyncRuns', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, {onDelete: 'cascade'}),
    connectionId: uuid('connectionId').notNull().references(() => bankConnections.id, {onDelete: 'cascade'}),
    bankSessionId: uuid('bankSessionId').references(() => bankSessions.id, {onDelete: 'set null'}),
    // `manual` est soumis au quota quotidien, `auto` à l'intervalle minimal.
    trigger: varchar('trigger', {length: 16}).$type<BankSyncTrigger>().notNull().default('manual'),
    startedAt: timestamp('startedAt', {withTimezone: true}).notNull().defaultNow(),
    finishedAt: timestamp('finishedAt', {withTimezone: true}),
    status: varchar('status', {length: 32}).$type<BankSyncRunStatus>().notNull().default('running'),
    accountsSynced: integer('accountsSynced').notNull().default(0),
    transactionsImported: integer('transactionsImported').notNull().default(0),
    errorCode: varchar('errorCode', {length: 64}),
    createdAt: timestamp('createdAt', {withTimezone: true}).notNull().defaultNow(),
}, (table) => {
    return [
        index('bank_sync_runs_user_idx').on(table.userId),
        index('bank_sync_runs_connection_idx').on(table.connectionId),
        index('bank_sync_runs_user_started_idx').on(table.userId, table.startedAt),
        index('bank_sync_runs_status_idx').on(table.status),
        // Une seule synchronisation en cours par connexion : l'invariant est
        // garanti par la base, pas par un SELECT applicatif qui laisserait une
        // fenêtre de course entre planificateur, ouverture d'app et mapping.
        uniqueIndex('bank_sync_runs_running_connection_idx')
            .on(table.connectionId)
            .where(sql`${table.status} = 'running'`),
    ]
})

export const bankSyncRunRelations = relations(bankSyncRuns, ({one}) => ({
    user: one(users, {
        fields: [bankSyncRuns.userId],
        references: [users.id],
    }),
    connection: one(bankConnections, {
        fields: [bankSyncRuns.connectionId],
        references: [bankConnections.id],
    }),
    bankSession: one(bankSessions, {
        fields: [bankSyncRuns.bankSessionId],
        references: [bankSessions.id],
    }),
}))

export type BankSyncRun = typeof bankSyncRuns.$inferSelect
export type NewBankSyncRun = typeof bankSyncRuns.$inferInsert
