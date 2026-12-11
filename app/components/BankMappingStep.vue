<template>
  <div class="space-y-4">
    <div v-if="loading" class="space-y-2" aria-live="polite">
      <div v-for="i in 3" :key="i" class="h-20 animate-pulse rounded-lg bg-muted" />
      <p class="sr-only">Chargement de vos comptes bancaires…</p>
    </div>

    <div v-else-if="loadError" class="rounded-xl border border-negative/30 bg-negative/5 p-4 text-sm" role="alert">
      <p class="font-medium text-foreground">Impossible de charger vos comptes</p>
      <p class="mt-1 text-muted-foreground">{{ loadError }}</p>
      <p v-if="loadErrorAction" class="mt-0.5 text-[13px] text-muted-foreground">{{ loadErrorAction }}</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="btn btn-primary px-3 text-[13px]" @click="loadMapping">
          Réessayer
        </button>
        <button v-if="loadErrorCode === 'EB_CONSENT_EXPIRED'" type="button" class="btn btn-outline px-3 text-[13px]" @click="reconnect">
          Reconnecter ma banque
        </button>
        <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="emit('change-bank')">
          Changer de banque
        </button>
      </div>
    </div>

    <EmptyState
        v-else-if="accounts.length === 0"
        :icon="Wallet"
        title="Aucun compte partagé"
        description="Votre banque n’a renvoyé aucun compte. Dans Enable Banking, ouvrez votre application puis « Activate by linking accounts » et sélectionnez au moins un compte."
    >
      <div class="mt-2 flex flex-wrap justify-center gap-2">
        <button type="button" class="btn btn-primary px-3 text-[13px]" @click="loadMapping">
          Réessayer
        </button>
        <a
            href="https://enablebanking.com"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-outline px-3 text-[13px]"
        >
          Ouvrir Enable Banking
          <ExternalLink class="h-4 w-4" aria-hidden="true" />
          <span class="sr-only">(nouvel onglet)</span>
        </a>
        <NuxtLink to="/transactions" class="btn btn-ghost px-3 text-[13px]">
          Importer un CSV
        </NuxtLink>
      </div>
    </EmptyState>

    <template v-else>
      <div class="flex flex-col gap-1 rounded-lg border border-positive/30 bg-positive/5 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="text-sm font-medium text-foreground">{{ context?.session.aspspName ?? 'Banque connectée' }}</p>
          <p class="text-[13px] text-muted-foreground">
            {{ accounts.length }} compte{{ accounts.length > 1 ? 's' : '' }} partagé{{ accounts.length > 1 ? 's' : '' }}.
            Choisissez ceux à importer.
          </p>
        </div>
        <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="emit('change-bank')">
          Changer de banque
        </button>
      </div>

      <div
          v-if="showOverlapWarning"
          class="rounded-lg border border-warning/30 bg-warning/5 p-3 text-[13px]"
          role="status"
      >
        <p class="font-medium text-foreground">Des transactions existent déjà sur cette période</p>
        <p class="mt-0.5 text-muted-foreground">{{ overlapWarningSummary }}</p>
        <p v-if="overlapWarning.newTargets > 0" class="mt-0.5 text-muted-foreground">
          Créer un nouveau compte AirGap les compterait deux fois : rattachez un compte existant
          ou choisissez « Depuis ma dernière transaction ».
        </p>
        <p v-if="autoImportPaused" class="mt-0.5 font-medium text-foreground">
          L’import automatique est en pause : vérifiez le rattachement puis lancez-le.
        </p>
      </div>

      <div class="space-y-2">
        <div
            v-for="account in accounts"
            :key="account.id"
            class="rounded-lg border border-border bg-card p-3"
        >
          <label class="flex min-h-11 cursor-pointer items-start gap-3">
            <input
                v-model="getAccountSelection(account.id).selected"
                type="checkbox"
                class="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-primary"
            >
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span class="text-[13px] font-medium text-foreground">{{ account.name || 'Compte bancaire' }}</span>
                <span v-if="account.ibanMask" class="font-mono text-xs text-muted-foreground">{{ account.ibanMask }}</span>
                <span v-if="account.currency && account.currency !== 'EUR'" class="rounded-full border border-negative/30 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-negative">
                  {{ account.currency }}
                </span>
              </span>
              <span class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                <span>Solde banque</span>
                <Amount v-if="account.lastBalance !== null" :value="account.lastBalance" class="text-[13px] text-foreground" />
                <span v-else>non communiqué</span>
                <span v-if="account.linkedAccount">· déjà lié à « {{ account.linkedAccount.accountName }} »</span>
              </span>
            </span>
          </label>

          <div v-if="getAccountSelection(account.id).selected" class="mt-2 border-t border-border pt-2">
            <label :for="`bank-target-${account.id}`" class="mb-1 block text-xs font-medium text-muted-foreground">
              Rattacher à
            </label>
            <select
                :id="`bank-target-${account.id}`"
                v-model="getAccountSelection(account.id).target"
                class="input-base text-[13px]"
            >
              <option value="new">Nouveau compte AirGap</option>
              <option
                  v-for="option in getAvailableAccounts(account.id)"
                  :key="option.id"
                  :value="option.id"
              >
                {{ option.accountName }} · {{ formatCurrency(option.currentBalance) }}
              </option>
            </select>
            <p v-if="overlapFor(account.id) > 0" class="mt-1 text-xs text-warning">
              Ce compte contient déjà {{ overlapFor(account.id) }}
              transaction{{ overlapFor(account.id) > 1 ? 's' : '' }} sur la période.
            </p>
          </div>
        </div>
      </div>

      <fieldset class="rounded-lg border border-border p-3">
        <legend class="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Historique à importer</legend>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Mode d’import de l’historique">
          <button
              v-for="days in BANK_HISTORY_DAYS"
              :key="days"
              type="button"
              role="radio"
              :aria-checked="importMode === 'period' && historyDays === days"
              :disabled="importMode === 'since'"
              class="btn min-h-11 px-3 text-[13px] disabled:opacity-50"
              :class="importMode === 'period' && historyDays === days ? 'btn-primary' : 'btn-outline'"
              @click="selectPeriod(days)"
          >
            {{ days }} jours
          </button>
          <button
              type="button"
              role="radio"
              :aria-checked="importMode === 'since'"
              class="btn min-h-11 px-3 text-[13px]"
              :class="importMode === 'since' ? 'btn-primary' : 'btn-outline'"
              @click="selectSinceLastTransaction"
          >
            Depuis ma dernière transaction
          </button>
        </div>
        <p class="mt-2 text-xs text-muted-foreground">
          <template v-if="importMode === 'since'">
            L’import reprend au lendemain de la dernière transaction du compte rattaché.
            Si ce compte est vide, l’historique par défaut de {{ BANK_DEFAULT_HISTORY_DAYS }} jours s’applique.
            Un historique déjà importé pour ce compte bancaire est conservé.
          </template>
          <template v-else>
            Les transactions antérieures à cette période sont résumées dans le solde initial.
          </template>
        </p>
        <p v-if="sinceModeWithoutAccount" class="mt-2 text-xs text-warning">
          Choisissez un compte AirGap existant : sans historique, la reprise ne peut pas être calculée.
        </p>
      </fieldset>

      <div v-if="importError" class="rounded-xl border border-negative/30 bg-negative/5 p-3 text-sm" role="alert">
        <p class="font-medium text-foreground">L’opération n’a pas abouti</p>
        <p class="mt-0.5 text-muted-foreground">{{ importError }}</p>
        <p v-if="importErrorAction" class="mt-0.5 text-[13px] text-muted-foreground">{{ importErrorAction }}</p>
      </div>

      <div v-if="result" class="rounded-lg border border-border p-3">
        <BankImportResult
            :result="result"
            :rolling-back="rollingBack"
            @rollback="rollback"
            @add-bank="emit('change-bank')"
        />
      </div>

      <div v-else class="space-y-2">
        <p v-if="importing" class="text-[13px] text-muted-foreground">
          Import automatique en cours avec les valeurs par défaut. Annulez le lot pour modifier le
          rattachement ou l’historique.
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <button
              type="button"
              class="btn btn-primary min-h-11 px-4 text-[13px]"
              :disabled="!importReady || importing || sinceModeWithoutAccount"
              @click="importAccounts()"
          >
            <Loader2 v-if="importing" class="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <Download v-else class="h-4 w-4" aria-hidden="true" />
            {{ importing ? 'Import en cours…' : `Importer${selectedCount > 0 ? ` ${selectedCount} compte${selectedCount > 1 ? 's' : ''}` : ''}` }}
          </button>
          <p v-if="!importReady" class="text-[13px] text-muted-foreground">
            Sélectionnez au moins un compte.
          </p>
        </div>
      </div>

      <p class="text-xs text-muted-foreground">
        Seules les transactions en euros et au statut « comptabilisé » sont importées. Les libellés peuvent être
        catégorisés ensuite dans AirGap.
      </p>
    </template>

    <p class="sr-only" aria-live="polite">{{ liveMessage }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Download, ExternalLink, Loader2, Wallet } from 'lucide-vue-next'
import {
  BANK_HISTORY_DAYS,
  BANK_DEFAULT_HISTORY_DAYS,
  type BankHistoryDays
} from '~~/shared/bank'
import {
  buildBankImportPayload,
  getBankOverlapWarning,
  getDefaultBankMappingSelection,
  getSelectedBankAccounts,
  isBankImportReady,
  shouldAutoStartBankImport,
  type AirGapAccountOption,
  type BankAccountOverlap,
  type BankAccountSelection,
  type BankImportPayload,
  type BankMappingAccount,
  type BankMappingContext,
  type BankMappingSelection
} from '~/lib/bankMapping'
import { formatCurrency } from '~/lib/format'
import { useConfirm } from '~/composables/useConfirm'
import { useToast } from '~/composables/useToast'
import type { BankSyncResult } from '~/components/BankImportResult.vue'

type MappingResponse = BankMappingContext & {
  success: boolean
}

type AccountsResponse = {
  accounts?: AirGapAccountOption[]
}

type SyncResponse = BankSyncResult & {
  success: boolean
  reason?: 'interval' | 'in_progress'
}

type SyncRequest = BankImportPayload & {
  mode?: 'auto'
}

/** Un import automatique par session bancaire et par navigateur. */
const AUTO_IMPORT_STORAGE_PREFIX = 'airgap:bank-auto-import:'

const emit = defineEmits<{
  'change-bank': []
  imported: []
}>()

const { confirm } = useConfirm()
const { show } = useToast()

const loading = ref(true)
const context = ref<BankMappingContext | null>(null)
const accounts = ref<BankMappingAccount[]>([])
const airgapAccounts = ref<AirGapAccountOption[]>([])
const selection = ref<BankMappingSelection>({})
const historyDays = ref<BankHistoryDays>(BANK_DEFAULT_HISTORY_DAYS)
const importMode = ref<'period' | 'since'>('period')
const overlaps = ref<BankAccountOverlap[]>([])
const importing = ref(false)
const rollingBack = ref(false)
const result = ref<BankSyncResult | null>(null)
const autoImportAttempted = ref(false)
const autoImportPaused = ref(false)
const loadError = ref<string | null>(null)
const loadErrorAction = ref<string | null>(null)
const loadErrorCode = ref<string | null>(null)
const importError = ref<string | null>(null)
const importErrorAction = ref<string | null>(null)

const selectedCount = computed(() => getSelectedBankAccounts(accounts.value, selection.value).length)
const importReady = computed(() => isBankImportReady(accounts.value, selection.value))
const overlapWarning = computed(() => getBankOverlapWarning(
  accounts.value,
  selection.value,
  overlaps.value
))
const showOverlapWarning = computed(() => importMode.value === 'period' && overlapWarning.value.hasRisk)
const sinceModeWithoutAccount = computed(() => importMode.value === 'since'
  && getSelectedBankAccounts(accounts.value, selection.value)
    .some((account) => (selection.value[account.id]?.target ?? 'new') === 'new'))
const overlapAccountNames = computed(() => new Map(
  airgapAccounts.value.map((account) => [account.id, account.accountName])
))
const overlapWarningSummary = computed(() => {
  const names = (accountId: string): string =>
    overlapAccountNames.value.get(accountId) ?? 'un compte'
  const parts = overlapWarning.value.targeted.map((item) =>
    `« ${names(item.airgapAccountId)} » contient déjà ${item.transactionCount} `
    + `transaction${item.transactionCount > 1 ? 's' : ''} sur la période`
  )

  if (parts.length === 0 && overlaps.value.length > 0) {
    const total = overlaps.value.reduce((sum, item) => sum + item.transactionCount, 0)
    const accountsList = overlaps.value
      .slice(0, 3)
      .map((item) => `« ${names(item.accountId)} »`)
      .join(', ')
    const verb = overlaps.value.length === 1 ? 'contient' : 'contiennent'

    parts.push(`${accountsList} ${verb} déjà ${total} transaction${total > 1 ? 's' : ''} sur la période`)
  }

  return parts.join(' · ')
})
const liveMessage = computed(() => {
  if (importing.value) return 'Import bancaire en cours.'
  if (rollingBack.value) return 'Annulation du lot en cours.'
  if (result.value) return `${getImportLabel(result.value.status)} : ${result.value.transactionsImported} transactions importées.`

  return `${selectedCount.value} compte${selectedCount.value > 1 ? 's' : ''} sélectionné${selectedCount.value > 1 ? 's' : ''}.`
})

const getImportLabel = (status: BankSyncResult['status']): string => {
  if (status === 'success') return 'Import terminé'
  if (status === 'partial') return 'Import partiel'
  if (status === 'failed') return 'Import échoué'

  return 'Import ignoré'
}

const getErrorPayload = (error: unknown): { message?: string, action?: string, code?: string } => {
  const data = (error as { data?: { message?: string, action?: string, code?: string } })?.data

  return {
    message: data?.message,
    action: data?.action,
    code: data?.code
  }
}

const applyMapping = (response: MappingResponse): void => {
  context.value = response
  accounts.value = response.accounts
  selection.value = getDefaultBankMappingSelection(response.accounts)
  loadError.value = null
  loadErrorAction.value = null
  loadErrorCode.value = null
}

const loadMapping = async (): Promise<void> => {
  loading.value = true
  loadError.value = null
  loadErrorAction.value = null
  loadErrorCode.value = null

  try {
    const [mapping, accountsResponse] = await Promise.all([
      $fetch<MappingResponse>('/api/bank/enablebanking/accounts'),
      $fetch<AccountsResponse>('/api/accounts').catch(() => ({ accounts: [] }))
    ])

    airgapAccounts.value = accountsResponse.accounts ?? []
    applyMapping(mapping)
    await loadOverlap()
  } catch (error) {
    const payload = getErrorPayload(error)
    loadError.value = payload.message ?? 'Impossible de charger vos comptes bancaires.'
    loadErrorAction.value = payload.action ?? null
    loadErrorCode.value = payload.code ?? null
  } finally {
    loading.value = false
  }

  await autoImportOnce()
}

const hasAutoImportRun = (): boolean => {
  const sessionId = context.value?.session.id
  if (!sessionId) return true

  try {
    return Boolean(sessionStorage.getItem(`${AUTO_IMPORT_STORAGE_PREFIX}${sessionId}`))
  } catch {
    return false
  }
}

const markAutoImportRun = (): void => {
  const sessionId = context.value?.session.id
  if (!sessionId) return

  try {
    sessionStorage.setItem(`${AUTO_IMPORT_STORAGE_PREFIX}${sessionId}`, '1')
  } catch {
    // Stockage indisponible : le drapeau mémoire suffit pour ce montage.
  }
}

/**
 * Dès que le compte bancaire est lié (retour PSD2), l'import démarre seul avec
 * les valeurs par défaut. L'annulation du lot reste le moyen de changer le
 * rattachement ou l'historique puis de relancer manuellement.
 */
const autoImportOnce = async (): Promise<void> => {
  const attempted = autoImportAttempted.value || hasAutoImportRun()

  if (!shouldAutoStartBankImport(accounts.value, selection.value, attempted)) return

  // Ne jamais importer automatiquement dans un nouveau compte quand des
  // transactions existent déjà sur la période : les totaux seraient doublés.
  // L'utilisateur choisit alors explicitement le rattachement ou le mode
  // « depuis ma dernière transaction ».
  if (showOverlapWarning.value) {
    autoImportPaused.value = true
    return
  }

  autoImportAttempted.value = true
  markAutoImportRun()
  await importAccounts('auto')
}

const getAccountSelection = (bankAccountId: string): BankAccountSelection => {
  if (!selection.value[bankAccountId]) {
    selection.value[bankAccountId] = { selected: true, target: 'new' }
  }

  return selection.value[bankAccountId]!
}

const getAvailableAccounts = (bankAccountId: string): AirGapAccountOption[] => {
  const used = new Set<string>()

  for (const account of accounts.value) {
    if (account.id === bankAccountId) continue

    const target = selection.value[account.id]?.target
    if (target && target !== 'new') used.add(target)
  }

  return airgapAccounts.value.filter((account) => !used.has(account.id))
}

const selectPeriod = (days: BankHistoryDays): void => {
  importMode.value = 'period'
  historyDays.value = days
}

const selectSinceLastTransaction = (): void => {
  importMode.value = 'since'
}

const overlapFor = (bankAccountId: string): number => {
  if (importMode.value !== 'period') return 0

  const target = selection.value[bankAccountId]?.target ?? 'new'
  if (target === 'new') return 0

  return overlaps.value.find((overlap) => overlap.accountId === target)?.transactionCount ?? 0
}

/**
 * Charge le volume de transactions déjà présentes par compte AirGap.
 *
 * Un échec ne bloque pas le parcours : l'avertissement est un garde-fou, pas
 * une condition d'import.
 */
const loadOverlap = async (): Promise<void> => {
  if (importMode.value !== 'period') {
    overlaps.value = []
    return
  }

  try {
    const response = await $fetch<{ accounts?: BankAccountOverlap[] }>(
      '/api/bank/enablebanking/overlap',
      { query: { days: historyDays.value } }
    )

    overlaps.value = response.accounts ?? []
  } catch {
    overlaps.value = []
  }
}

const importAccounts = async (mode: 'manual' | 'auto' = 'manual'): Promise<void> => {
  if (!importReady.value || importing.value || sinceModeWithoutAccount.value) return

  importing.value = true
  result.value = null
  importError.value = null
  importErrorAction.value = null

  try {
    const body: SyncRequest = buildBankImportPayload(
      accounts.value,
      selection.value,
      historyDays.value,
      importMode.value === 'since'
    )
    if (mode === 'auto') body.mode = 'auto'

    const response = await $fetch<SyncResponse>('/api/bank/enablebanking/sync', {
      method: 'POST',
      body
    })

    // Un skip ne produit aucun résultat : on laisse le bouton disponible pour
    // relancer (une autre synchronisation était déjà en cours).
    if (response.status === 'skipped') {
      show(
        response.reason === 'in_progress'
          ? 'Une synchronisation est déjà en cours. Réessayez dans un instant.'
          : 'Vos comptes sont déjà à jour.'
      )
      return
    }

    result.value = response
    emit('imported')

    if (response.status === 'success') {
      show('Transactions bancaires importées.', { tone: 'positive' })
    } else if (response.status === 'partial') {
      show('Import partiel : vérifiez les comptes en échec.', { tone: 'negative' })
    } else if (response.status === 'failed') {
      show('Aucun compte n’a pu être importé.', { tone: 'negative' })
    }
  } catch (error) {
    const payload = getErrorPayload(error)
    importError.value = payload.message ?? 'L’import a échoué.'
    importErrorAction.value = payload.action ?? null
  } finally {
    importing.value = false
  }
}

const rollback = async (): Promise<void> => {
  if (!result.value?.runId || rollingBack.value) return

  const accepted = await confirm({
    title: 'Annuler ce lot d’import',
    description: 'Les transactions importées par cette synchronisation seront supprimées. Vos saisies manuelles et les imports précédents sont conservés.',
    confirmLabel: 'Annuler le lot',
    cancelLabel: 'Conserver',
    tone: 'danger'
  })

  if (!accepted) return

  rollingBack.value = true
  importError.value = null
  importErrorAction.value = null

  try {
    await $fetch(`/api/bank/enablebanking/sync/runs/${result.value.runId}`, { method: 'DELETE' })
    show('Lot d’import annulé.', { tone: 'positive' })
    result.value = null
    emit('imported')
    await loadMapping()
  } catch (error) {
    const payload = getErrorPayload(error)
    importError.value = payload.message ?? 'Impossible d’annuler ce lot.'
    importErrorAction.value = payload.action ?? null
  } finally {
    rollingBack.value = false
  }
}

const reconnect = async (): Promise<void> => {
  try {
    const response = await $fetch<{ url?: string }>('/api/bank/enablebanking/reconnect', { method: 'POST' })

    if (!response.url) throw new Error('URL de reconnexion absente')

    window.location.assign(response.url)
  } catch (error) {
    const payload = getErrorPayload(error)
    loadError.value = payload.message ?? 'Impossible de relancer la connexion.'
    loadErrorAction.value = payload.action ?? null
  }
}

onMounted(() => {
  void loadMapping()
})

watch([historyDays, importMode], () => {
  void loadOverlap()
})

defineExpose({ loadMapping })
</script>
