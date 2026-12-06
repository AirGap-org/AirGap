import { pgTable, uuid, varchar, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";

/**
 * Codes de secours 2FA à usage unique. Comme les jetons d'authentification,
 * seuls les HMAC sont stockés.
 */
export const twoFactorRecoveryCodes = pgTable('twoFactorRecoveryCodes', {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    userId: uuid('userId').notNull().references(() => users.id, { onDelete: 'cascade' }),
    codeHash: varchar('codeHash', { length: 64 }).notNull(),
    usedAt: timestamp('usedAt'),
    createdAt: timestamp('createdAt').notNull().defaultNow(),
}, (table) => {
    return [
        uniqueIndex('two_factor_recovery_user_hash_idx').on(table.userId, table.codeHash),
        index('two_factor_recovery_user_used_idx').on(table.userId, table.usedAt),
    ];
});

export const twoFactorRecoveryCodeRelations = relations(twoFactorRecoveryCodes, ({ one }) => ({
    user: one(users, {
        fields: [twoFactorRecoveryCodes.userId],
        references: [users.id],
    }),
}));
