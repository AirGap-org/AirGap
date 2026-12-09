import { Pool } from 'pg'
import { getBankFunnel } from './bank-funnel-lib'

/**
 * Funnel de la connexion bancaire, sans donnée sensible.
 *
 * Usage :
 *   NUXT_DATABASE_URL="postgresql://..." npm run bank:funnel
 *   NUXT_DATABASE_URL="postgresql://..." npm run bank:funnel -- --days=7
 */

const connectionString = process.env.NUXT_DATABASE_URL

if (!connectionString) {
    throw new Error('NUXT_DATABASE_URL est requis.')
}

const daysArgument = process.argv.find((argument) => argument.startsWith('--days='))
const sinceDays = Number(daysArgument?.split('=')[1] ?? 30)

const pool = new Pool({ connectionString })

const run = async () => {
    const summary = await getBankFunnel(
        (text, values) => pool.query(text, values),
        { sinceDays }
    )

    console.log(`Funnel connexion bancaire — ${summary.sinceDays} jours (depuis ${summary.since})`)

    console.table(summary.steps.map((step) => ({
        'Étape': step.event,
        'Utilisateurs': step.users,
        'Événements': step.events,
        'Conversion': step.conversionFromPrevious === null ? '—' : `${step.conversionFromPrevious} %`,
        'Abandon': step.conversionFromPrevious === null ? '—' : `${Math.round((100 - step.conversionFromPrevious) * 10) / 10} %`,
        'Durée moyenne (s)': step.averageDurationMs === null ? '—' : Math.round(step.averageDurationMs / 100) / 10
    })))

    if (summary.errors.length > 0) {
        console.log('Erreurs par étape et code :')
        console.table(summary.errors)
    } else {
        console.log('Aucune erreur enregistrée sur la période.')
    }
}

run()
    .catch((error) => {
        console.error('Échec du calcul du funnel :', error)
        process.exitCode = 1
    })
    .finally(async () => {
        await pool.end()
    })
