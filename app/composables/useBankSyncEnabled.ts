/**
 * Flag de connexion bancaire partagé entre le serveur et le client.
 *
 * La valeur est initialisée côté serveur depuis `runtimeConfig.bankSync`
 * (surchargée par `NUXT_BANK_SYNC_ENABLED`) et sérialisée dans le payload SSR.
 * Le repli sur la configuration publique couvre un rendu purement client.
 */
export const useBankSyncEnabled = (): boolean => {
    const config = useRuntimeConfig()
    const fallback = Boolean(
        (config.public as { bankSync?: { enabled?: unknown } }).bankSync?.enabled
    )

    return useState<boolean>('bank-sync-enabled', () => fallback).value
}
