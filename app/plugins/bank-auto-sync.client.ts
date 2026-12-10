/**
 * Tentative de synchronisation bancaire à l'ouverture de l'application.
 *
 * C'est le comportement promis par le guide utilisateur : au maximum une
 * synchronisation toutes les 6 h. Le service serveur applique lui-même cet
 * intervalle et l'anti-concurrence, l'appel est donc sans risque. Il est
 * silencieux : aucune erreur n'est remontée à l'utilisateur, la tâche planifiée
 * et le bouton manuel restent les filets de sécurité.
 */
const AUTO_SYNC_STORAGE_KEY = 'airgap:bank-auto-sync-at'

export default defineNuxtPlugin(() => {
    if (!useBankSyncEnabled()) return

    const route = useRoute()
    const { loggedIn } = useUserSession()

    // L'écran de liaison lance déjà son propre import : on évite un conflit
    // `BANK_SYNC_IN_PROGRESS` au moment même où le consentement se termine.
    const isOnBankWizard = (): boolean => route.path.startsWith('/bank-sync')

    let attempted = false

    const attempt = (): void => {
        if (attempted || !loggedIn.value || isOnBankWizard()) return

        attempted = true

        try {
            if (sessionStorage.getItem(AUTO_SYNC_STORAGE_KEY)) return

            sessionStorage.setItem(AUTO_SYNC_STORAGE_KEY, String(Date.now()))
        } catch {
            // Stockage indisponible (navigation privée stricte) : on garde
            // l'appel unique par chargement, sans persistance.
        }

        void $fetch('/api/bank/enablebanking/sync', {
            method: 'POST',
            body: { mode: 'auto' }
        }).catch(() => undefined)
    }

    // `useUserSession` est hydratée depuis le payload SSR ; le watch couvre le
    // cas d'une connexion survenue après le chargement de l'application.
    const stop = watch(loggedIn, (value) => {
        if (!value) return

        attempt()
        stop()
    })

    attempt()
})
