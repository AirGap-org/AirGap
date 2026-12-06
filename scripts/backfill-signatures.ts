import { Pool } from 'pg'
import { decryptText } from '../server/utils/crypto'
import { transactionSignature } from '../server/utils/signature'

/**
 * Calcule les signatures d'import manquantes sur les transactions existantes.
 * Idempotent : les lignes déjà signées sont ignorées.
 *
 * La signature v2 inclut le compte et un numéro d'occurrence : deux
 * transactions identiques le même jour reçoivent donc deux signatures
 * distinctes. Les occurrences sont calculées par utilisateur.
 *
 * Usage :
 *   NUXT_DATABASE_URL="postgresql://..." npm run db:backfill-signatures
 */

const connectionString = process.env.NUXT_DATABASE_URL

if (!connectionString) {
    throw new Error('NUXT_DATABASE_URL est requis.')
}

const pool = new Pool({ connectionString })

const isCorrupted = (value: string) => value === 'Donnée protégée' || value === 'Donnée corrompue'

const run = async () => {
    const { rows } = await pool.query<{
        id: string
        userId: string
        accountId: string | null
        date: Date
        amount: string
        description: string | null
    }>('SELECT id, "userId", "accountId", date, amount, description FROM transactions WHERE import_signature IS NULL ORDER BY date, id')

    const occurrences = new Map<string, number>()
    let updated = 0
    let skipped = 0

    for (const row of rows) {
        const description = decryptText(row.description || '')

        if (!description || isCorrupted(description)) {
            skipped++
            continue
        }

        const occurrenceKey = [
            row.userId,
            new Date(row.date).toISOString().slice(0, 10),
            String(Number(row.amount)),
            description.trim().toLowerCase(),
            row.accountId ?? ''
        ].join('|')
        const occurrence = occurrences.get(occurrenceKey) ?? 0
        occurrences.set(occurrenceKey, occurrence + 1)

        const signature = transactionSignature(row.date, row.amount, description, {
            accountId: row.accountId,
            occurrence
        })

        await pool.query('UPDATE transactions SET import_signature = $1 WHERE id = $2', [signature, row.id])
        updated++
    }

    console.log(`${updated} signature(s) calculée(s), ${skipped} ligne(s) ignorée(s).`)
}

run()
    .catch((error) => {
        console.error('Échec du backfill des signatures :', error)
        process.exitCode = 1
    })
    .finally(async () => {
        await pool.end()
    })
