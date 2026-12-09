/**
 * Expose le flag serveur `bankSync.enabled` au rendu SSR.
 *
 * `NUXT_BANK_SYNC_ENABLED` surcharge `runtimeConfig.bankSync.enabled` à
 * l'exécution, mais pas `runtimeConfig.public` (qui exigerait
 * `NUXT_PUBLIC_BANK_SYNC_ENABLED`). On copie donc la valeur dans `useState`
 * pour que l'UI et l'API restent pilotées par la même variable, y compris
 * quand l'image a été buildée avec le flag désactivé.
 */
export default defineNuxtPlugin(() => {
    const config = useRuntimeConfig()
    const enabled = Boolean(
        (config as { bankSync?: { enabled?: unknown } }).bankSync?.enabled
    )

    useState<boolean>('bank-sync-enabled', () => enabled)
})
