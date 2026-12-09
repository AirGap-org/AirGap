import { computed, ref } from 'vue'
import {
    formatBankConsent,
    formatBankLastSync,
    getBankConnectionBadge,
    getBankDisplayName,
    getBankExpirationNotice,
    type BankStatusPayload
} from '~/lib/bankUi'
import { useToast } from '~/composables/useToast'
import { useConfirm } from '~/composables/useConfirm'

type SyncResponse = {
    status?: string
    reason?: string
    transactionsImported?: number
    accountsSynced?: number
}

type ReconnectResponse = {
    url?: string
}

/**
 * État partagé de la connexion bancaire côté client.
 *
 * Le flag public `bankSync.enabled` évite tout appel réseau et masque l'UI
 * quand la fonctionnalité est désactivée sur l'instance.
 */
export function useBankConnection() {
    const config = useRuntimeConfig()
    const requestFetch = useRequestFetch()
    const { show } = useToast()
    const { confirm } = useConfirm()

    const enabled = computed(() => Boolean(
        (config.public as { bankSync?: { enabled?: unknown } }).bankSync?.enabled
    ))

    const { data, pending, error, refresh } = useAsyncData<BankStatusPayload | null>(
        'bank-status',
        () => enabled.value
            ? requestFetch<BankStatusPayload>('/api/bank/enablebanking/status')
            : Promise.resolve(null),
        { default: () => null }
    )

    const syncing = ref(false)
    const reconnecting = ref(false)
    const disconnecting = ref(false)

    const configured = computed(() => Boolean(data.value?.configured))
    const connection = computed(() => data.value?.connection ?? null)
    const accountsCount = computed(() => data.value?.accountsCount ?? 0)
    const bankName = computed(() => getBankDisplayName(data.value?.bankName, connection.value?.appName))
    const statusBadge = computed(() => getBankConnectionBadge(connection.value?.status))
    const lastSyncLabel = computed(() => formatBankLastSync(data.value?.lastSyncAt))
    const consentLabel = computed(() => formatBankConsent(data.value?.consentValidUntil))
    const expirationNotice = computed(() => getBankExpirationNotice(
        data.value?.consentStatus,
        data.value?.consentValidUntil
    ))

    const sync = async (): Promise<void> => {
        if (syncing.value) return
        syncing.value = true

        try {
            const result = await $fetch<SyncResponse>('/api/bank/enablebanking/sync', {
                method: 'POST',
                body: { mode: 'manual' }
            })

            if (result.status === 'skipped') {
                show('Synchronisation récente : rien de nouveau à importer.')
            } else if (result.status === 'failed') {
                show('La synchronisation a échoué. Réessayez plus tard.', { tone: 'negative' })
            } else {
                const imported = result.transactionsImported ?? 0
                const message = imported > 0
                    ? `${imported} transaction${imported > 1 ? 's' : ''} importée${imported > 1 ? 's' : ''}.`
                    : 'Vos comptes sont à jour.'

                show(message, { tone: 'positive' })
            }
        } catch (requestError) {
            show(readErrorMessage(requestError, 'Impossible de synchroniser la banque.'), { tone: 'negative' })
        } finally {
            syncing.value = false
            await refresh()
        }
    }

    const reconnect = async (): Promise<void> => {
        if (reconnecting.value) return
        reconnecting.value = true

        try {
            const result = await $fetch<ReconnectResponse>('/api/bank/enablebanking/reconnect', {
                method: 'POST',
                body: {}
            })

            if (!result.url) {
                throw new Error('URL de consentement absente')
            }

            await navigateTo(result.url, { external: true })
        } catch (requestError) {
            show(readErrorMessage(requestError, 'Impossible de relancer le consentement.'), { tone: 'negative' })
            reconnecting.value = false
        }
    }

    const disconnect = async (): Promise<void> => {
        if (disconnecting.value) return

        const accepted = await confirm({
            title: 'Déconnecter la banque',
            description: 'Les transactions déjà importées sont conservées. Vous pourrez reconnecter une banque plus tard.',
            confirmLabel: 'Déconnecter',
            tone: 'danger'
        })
        if (!accepted) return

        disconnecting.value = true

        try {
            await $fetch('/api/bank/enablebanking/connection', {
                method: 'DELETE',
                body: { deleteImportedTransactions: false }
            })
            show('Banque déconnectée.')
            await refresh()
        } catch (requestError) {
            show(readErrorMessage(requestError, 'Impossible de déconnecter la banque.'), { tone: 'negative' })
        } finally {
            disconnecting.value = false
        }
    }

    return {
        enabled,
        pending,
        error,
        refresh,
        configured,
        connection,
        accountsCount,
        bankName,
        statusBadge,
        lastSyncLabel,
        consentLabel,
        expirationNotice,
        syncing,
        reconnecting,
        disconnecting,
        sync,
        reconnect,
        disconnect
    }
}

const readErrorMessage = (error: unknown, fallback: string): string => {
    const candidate = error as { data?: { message?: unknown }, message?: unknown }
    const message = candidate?.data?.message ?? candidate?.message

    return typeof message === 'string' && message.trim() ? message : fallback
}
