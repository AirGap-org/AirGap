import { isBankSyncEnabled, getBankApiBaseUrl } from '#server/utils/bankFeature'
import { syncAllBankConnections } from '#server/services/bank/sync.service'

/**
 * Synchronisation bancaire planifiée.
 *
 * Déclenchée par `nitro.scheduledTasks` (toutes les heures) : le service
 * applique lui-même l'intervalle minimal de 6 h et l'anti-concurrence. Le flag
 * `bankSync.enabled` est lu au runtime, donc une image livrée avec la
 * fonctionnalité désactivée ne fait aucun appel réseau.
 */
export default defineTask({
    meta: {
        name: 'bank:sync',
        description: 'Synchronise les comptes bancaires Enable Banking'
    },
    async run() {
        if (!isBankSyncEnabled()) {
            return { result: { skipped: true, reason: 'disabled' } }
        }

        const summary = await syncAllBankConnections({
            deps: { baseUrl: getBankApiBaseUrl() }
        })

        // Compteurs uniquement : aucune donnée bancaire ni personnelle.
        if (summary.connections > 0) {
            console.info('[bank] synchro automatique', summary)
        }

        return { result: summary }
    }
})
