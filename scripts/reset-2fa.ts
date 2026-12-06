import { Pool } from 'pg'

/**
 * Réinitialise la 2FA d'un compte bloqué :
 * - désactive la 2FA et supprime le secret TOTP ;
 * - supprime les codes de secours ;
 * - incrémente session_version pour invalider les sessions en attente.
 *
 * Usage :
 *   NUXT_DATABASE_URL="postgresql://..." npm run 2fa:reset -- email@exemple.fr
 */

const email = process.argv[2]?.trim().toLowerCase()

if (!email) {
    console.error('Usage : npm run 2fa:reset -- email@exemple.fr')
    process.exit(1)
}

const connectionString = process.env.NUXT_DATABASE_URL

if (!connectionString) {
    throw new Error('NUXT_DATABASE_URL est requis pour réinitialiser la 2FA.')
}

const pool = new Pool({ connectionString })

const run = async () => {
    const client = await pool.connect()

    try {
        await client.query('BEGIN')

        const { rows } = await client.query<{
            id: string
            email: string
            two_factor_enabled: boolean
            has_secret: boolean
        }>(`
            SELECT id, email, two_factor_enabled, (two_factor_secret IS NOT NULL) AS has_secret
            FROM users
            WHERE lower(email) = $1
            FOR UPDATE
        `, [email])

        if (rows.length === 0) {
            throw new Error(`Aucun utilisateur trouvé pour ${email}.`)
        }

        if (rows.length > 1) {
            throw new Error(`Plusieurs utilisateurs partagent l'email ${email}. Réinitialisez-les un par un.`)
        }

        const user = rows[0]!

        console.log(
            `Compte ${user.email} : 2FA ${user.two_factor_enabled ? 'activée' : 'désactivée'}, `
            + `secret ${user.has_secret ? 'présent' : 'absent'}.`
        )

        await client.query(`
            UPDATE users
            SET two_factor_enabled = false,
                two_factor_secret = NULL,
                session_version = session_version + 1,
                "updatedAt" = now()
            WHERE id = $1
        `, [user.id])

        const table = await client.query<{ reg: string | null }>(
            `SELECT to_regclass('public."twoFactorRecoveryCodes"') AS reg`
        )

        let deleted = 0

        if (table.rows[0]?.reg) {
            const result = await client.query(
                'DELETE FROM "twoFactorRecoveryCodes" WHERE "userId" = $1',
                [user.id]
            )
            deleted = result.rowCount ?? 0
        } else {
            console.warn('Table "twoFactorRecoveryCodes" absente : appliquez la migration 0011.')
        }

        await client.query('COMMIT')

        console.log(`2FA réinitialisée pour ${user.email}. ${deleted} code(s) de secours supprimé(s).`)
        console.log('Déconnectez-vous puis reconnectez-vous pour repartir sur une session propre.')
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally {
        client.release()
    }
}

run()
    .catch((error) => {
        console.error('Échec de la réinitialisation 2FA :', error instanceof Error ? error.message : error)
        process.exitCode = 1
    })
    .finally(async () => {
        await pool.end()
    })
