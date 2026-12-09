import { beforeEach, describe, expect, it } from 'vitest'
import { eq, sql } from 'drizzle-orm'
import { Pool } from 'pg'
import { db } from '#server/db'
import { bankConnections, bankEvents, users } from '~~/drizzle/schema'
import {
    recordBankEvent,
    sanitizeBankDuration,
    sanitizeBankErrorCode
} from '#server/utils/bankTelemetry'
import { getBankFunnel } from '../../scripts/bank-funnel-lib'
import { createBankConnection } from '../helpers/bank'
import { createUser, resetDb } from '../helpers/db'

const countEvents = async (userId: string): Promise<number> => {
    const rows = await db.select({ id: bankEvents.id }).from(bankEvents).where(eq(bankEvents.userId, userId))

    return rows.length
}

describe('télémétrie connexion bancaire', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('enregistre uniquement les champs non sensibles', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id)

        await recordBankEvent({
            userId: user.id,
            connectionId: connection.id,
            event: 'credentials_saved',
            outcome: 'success',
            durationMs: 123.7
        })
        await recordBankEvent({
            userId: user.id,
            event: 'verification_completed',
            outcome: 'error',
            errorCode: 'EB_UNAUTHORIZED',
            durationMs: -5
        })

        const rows = await db.select().from(bankEvents)
            .where(eq(bankEvents.userId, user.id))
            .orderBy(bankEvents.createdAt)

        expect(rows).toHaveLength(2)
        expect(rows[0]).toMatchObject({
            event: 'credentials_saved',
            connectionId: connection.id,
            outcome: 'success',
            durationMs: 124,
            step: null,
            errorCode: null
        })
        expect(rows[1]).toMatchObject({
            event: 'verification_completed',
            outcome: 'error',
            errorCode: 'EB_UNAUTHORIZED',
            durationMs: null
        })
    })

    it('ignore les événements inconnus et assainit les valeurs', async () => {
        const user = await createUser()

        await recordBankEvent({
            userId: user.id,
            event: 'evenement_inconnu' as never,
            outcome: 'success'
        })
        await recordBankEvent({
            userId: user.id,
            event: 'callback_completed',
            outcome: 'error',
            errorCode: 'FR7630006000011234567890189',
            durationMs: 9_999_999_999
        })

        const rows = await db.select().from(bankEvents).where(eq(bankEvents.userId, user.id))

        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
            event: 'callback_completed',
            errorCode: null,
            durationMs: 24 * 60 * 60 * 1000
        })

        expect(sanitizeBankErrorCode('EB_RATE_LIMITED')).toBe('EB_RATE_LIMITED')
        expect(sanitizeBankErrorCode('code libre avec espaces')).toBeNull()
        expect(sanitizeBankErrorCode('FR7630006000011234567890189')).toBeNull()
        expect(sanitizeBankDuration(-1)).toBeNull()
        expect(sanitizeBankDuration(1.6)).toBe(2)
        expect(sanitizeBankDuration(Number.NaN)).toBeNull()
    })

    it('ne contient aucune colonne de donnée bancaire ou personnelle', async () => {
        const result = await db.execute<{ column_name: string }>(sql`
            SELECT column_name
            FROM information_schema.columns
            WHERE table_name = 'bankEvents'
            ORDER BY ordinal_position
        `)

        expect(result.rows.map((row) => row.column_name)).toEqual([
            'id',
            'userId',
            'connectionId',
            'event',
            'step',
            'outcome',
            'errorCode',
            'durationMs',
            'createdAt'
        ])
    })

    it('conserve l’événement à la déconnexion et le supprime avec l’utilisateur', async () => {
        const user = await createUser()
        const connection = await createBankConnection(user.id)

        await recordBankEvent({
            userId: user.id,
            connectionId: connection.id,
            event: 'connection_disconnected',
            outcome: 'success'
        })

        await db.delete(bankConnections).where(eq(bankConnections.id, connection.id))

        const [afterDisconnect] = await db.select().from(bankEvents).where(eq(bankEvents.userId, user.id))
        expect(afterDisconnect?.connectionId).toBeNull()

        await db.delete(users).where(eq(users.id, user.id))
        expect(await countEvents(user.id)).toBe(0)
    })

    it('agrège le funnel à partir des événements réels', async () => {
        const pool = new Pool({ connectionString: process.env.NUXT_DATABASE_URL })
        const alice = await createUser({ email: 'funnel-alice@example.com' })
        const bob = await createUser({ email: 'funnel-bob@example.com' })

        await recordBankEvent({ userId: alice.id, event: 'wizard_opened', outcome: 'success' })
        await recordBankEvent({ userId: bob.id, event: 'wizard_opened', outcome: 'success' })
        await recordBankEvent({ userId: alice.id, event: 'credentials_saved', outcome: 'success' })
        await recordBankEvent({ userId: bob.id, event: 'credentials_saved', outcome: 'success' })
        await recordBankEvent({ userId: alice.id, event: 'verification_completed', outcome: 'success' })
        await recordBankEvent({ userId: alice.id, event: 'consent_started', outcome: 'success' })
        await recordBankEvent({ userId: alice.id, event: 'callback_completed', outcome: 'success' })
        await recordBankEvent({ userId: alice.id, event: 'mapping_viewed', outcome: 'success' })
        await recordBankEvent({ userId: alice.id, event: 'sync_completed', outcome: 'success' })
        await recordBankEvent({
            userId: bob.id,
            event: 'verification_completed',
            outcome: 'error',
            errorCode: 'EB_UNAUTHORIZED'
        })

        try {
            const summary = await getBankFunnel((text, values) => pool.query(text, values), { sinceDays: 1 })

            expect(summary.steps.map((step) => [step.event, step.users])).toEqual([
                ['wizard_opened', 2],
                ['credentials_saved', 2],
                ['verification_completed', 1],
                ['consent_started', 1],
                ['callback_completed', 1],
                ['mapping_viewed', 1],
                ['sync_completed', 1]
            ])
            expect(summary.steps[1].conversionFromPrevious).toBe(100)
            expect(summary.steps[2].conversionFromPrevious).toBe(50)
            expect(summary.errors).toEqual([
                { event: 'verification_completed', errorCode: 'EB_UNAUTHORIZED', count: 1 }
            ])
        } finally {
            await pool.end()
        }
    })
})
