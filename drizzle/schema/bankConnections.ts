import {pgTable, uuid, varchar, text, timestamp, index, uniqueIndex} from 'drizzle-orm/pg-core'
import {relations} from 'drizzle-orm'
import {users} from './users'
import {bankSessions} from './bankSessions'
import {bankAccounts} from './bankAccounts'
import {bankAuthRequests} from './bankAuthRequests'
import {bankSyncRuns} from './bankSyncRuns'

export type BankConnectionStatus = 'pending' | 'active' | 'expired' | 'revoked' | 'error'
export type BankEnvironment = 'SANDBOX' | 'PRODUCTION'

// Application Enable Banking enregistrée par l'utilisateur (modèle BYO).
export const bankConnections = pgTable('bankConnections', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, {onDelete: 'cascade'}),
    provider: varchar('provider', {length: 32}).notNull().default('enablebanking'),
    environment: varchar('environment', {length: 16}).$type<BankEnvironment>().notNull().default('SANDBOX'),
    appId: varchar('appId', {length: 255}).notNull(),
    // Clé privée chiffrée via encryptText : jamais de PEM en clair en base.
    encryptedPrivateKey: text('encryptedPrivateKey').notNull(),
    // SHA-256 hexadécimal de la SPKI (64 caractères).
    keyFingerprint: varchar('keyFingerprint', {length: 64}).notNull(),
    redirectUrl: varchar('redirectUrl', {length: 2048}).notNull(),
    // Nom de l'application Enable Banking, renseigné par la vérification.
    appName: varchar('appName', {length: 255}),
    // Certificat public X.509 généré en mode assisté (jamais la clé privée).
    certificatePem: text('certificatePem'),
    status: varchar('status', {length: 32}).$type<BankConnectionStatus>().notNull().default('pending'),
    verifiedAt: timestamp('verifiedAt', {withTimezone: true}),
    createdAt: timestamp('createdAt', {withTimezone: true}).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', {withTimezone: true}).notNull().defaultNow(),
}, (table) => {
    return [
        uniqueIndex('bank_connections_app_id_idx').on(table.appId),
        index('bank_connections_user_idx').on(table.userId),
        index('bank_connections_user_status_idx').on(table.userId, table.status),
    ]
})

export const bankConnectionRelations = relations(bankConnections, ({one, many}) => ({
    user: one(users, {
        fields: [bankConnections.userId],
        references: [users.id],
    }),
    sessions: many(bankSessions),
    accounts: many(bankAccounts),
    authRequests: many(bankAuthRequests),
    syncRuns: many(bankSyncRuns),
}))

export type BankConnection = typeof bankConnections.$inferSelect
export type NewBankConnection = typeof bankConnections.$inferInsert
