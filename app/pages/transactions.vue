<template>
  <div>
    <PageHeader title="Transactions" description="Recherchez, filtrez et ajustez vos mouvements.">
      <template #actions>
        <input ref="fileInput" type="file" accept=".csv" class="hidden" aria-label="Importer un fichier CSV" @change="onFileSelected">
        <button
            type="button"
            class="btn btn-ghost h-9"
            title="Aide des raccourcis clavier"
            aria-label="Aide des raccourcis clavier"
            @click="helpOpen = true"
        >
          <Keyboard class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
            type="button"
            class="btn btn-ghost h-9"
            :disabled="isPredictingAll"
            title="Catégoriser toutes les transactions avec l'IA"
            aria-label="Catégoriser toutes les transactions avec l'IA"
            @click="predictAllTransactions"
        >
          <Sparkles class="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" class="btn btn-outline h-9" :disabled="isParsing" @click="importGuideOpen = true">
          <Upload class="h-4 w-4" aria-hidden="true" />
          <span class="hidden sm:inline">
            {{ isParsing && importProgress
                ? `Import ${importProgress.done}/${importProgress.total}`
                : (isParsing ? 'Import…' : 'Importer') }}
          </span>
        </button>
        <button
            type="button"
            class="btn btn-outline h-9"
            :class="selectionMode ? 'border-primary/40 bg-primary/5 text-foreground' : ''"
            :aria-pressed="selectionMode"
            :aria-label="selectionMode ? 'Terminer la sélection' : 'Sélectionner des transactions'"
            @click="toggleSelectionMode"
        >
          <ListChecks class="h-4 w-4" aria-hidden="true" />
          <span class="hidden sm:inline">{{ selectionMode ? 'Terminer' : 'Sélectionner' }}</span>
        </button>
        <button type="button" class="btn btn-primary h-9" @click="openCreate">
          <Plus class="h-4 w-4" aria-hidden="true" />
          Nouvelle transaction
        </button>
      </template>
    </PageHeader>

    <TransactionFilters
        :search="searchQuery"
        :filters="filters"
        :categories="categories"
        :views="allViews"
        :result-count="filteredTransactions.length"
        :total-count="totalTransactions"
        @update:search="searchQuery = $event"
        @update:filters="filters = $event"
        @apply-view="applyView"
        @save-view="saveView"
        @delete-view="deleteView"
    />

    <div class="grid gap-4 min-[1024px]:grid-cols-[minmax(0,1fr)_340px] min-[1024px]:items-start">
      <section class="card">
        <div v-if="loading" class="divide-y divide-border">
          <div v-for="i in 7" :key="i" class="flex items-center gap-4 px-4 py-3">
            <div class="skeleton h-4 w-4" />
            <div class="skeleton h-4 flex-1" />
            <div class="skeleton h-4 w-20" />
          </div>
        </div>

        <EmptyState
            v-else-if="!filteredTransactions.length"
            :icon="ReceiptText"
            title="Aucune transaction"
            description="Ajoutez un mouvement ou ajustez vos filtres."
        >
          <button type="button" class="btn btn-primary mt-1" @click="openCreate">
            <Plus class="h-4 w-4" aria-hidden="true" />
            Nouvelle transaction
          </button>
        </EmptyState>

        <div v-else>
          <div v-for="group in groupedTransactions" :key="group.key">
            <div class="z-10 flex items-center justify-between border-b border-border bg-card/95 px-4 py-2 backdrop-blur md:sticky md:top-14">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{{ group.label }}</span>
              <span class="text-[11px] tabular-nums text-muted-foreground">{{ formatSignedCurrency(group.total) }}</span>
            </div>

            <div
                v-for="transaction in group.items"
                :key="transaction.id"
                :data-transaction-row="transaction.id"
                class="row group cursor-pointer border-b border-border last:border-0"
                :class="[
                  selectedId === transaction.id ? 'bg-accent' : '',
                  activeRowId === transaction.id ? 'ring-1 ring-inset ring-primary/50' : '',
                ]"
            >
              <label v-if="selectionMode" class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center" @click.stop>
                <input
                    type="checkbox"
                    class="h-5 w-5 shrink-0 cursor-pointer appearance-none rounded border border-border bg-card transition-colors checked:border-primary checked:bg-primary"
                    :checked="selectedIds.includes(transaction.id)"
                    :aria-label="`Sélectionner ${transaction.description}`"
                    @click.stop
                    @change="toggleSelection(transaction.id)"
                >
              </label>

              <button
                  type="button"
                  class="flex min-w-0 flex-1 items-center gap-3 text-left"
                  :aria-current="activeRowId === transaction.id ? 'true' : undefined"
                  @click="onRowClick(transaction)"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-foreground">{{ transaction.description }}</p>
                  <p class="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <span class="truncate">{{ rowSubtitle(transaction) }}</span>
                    <span
                        v-if="transaction.source === 'enablebanking'"
                        class="shrink-0 rounded-full border border-border px-1.5 text-[10px] uppercase tracking-wide"
                    >
                      Banque
                    </span>
                  </p>
                </div>
                <span class="shrink-0 text-sm font-medium tabular-nums" :class="rowTone(transaction)">
                  {{ rowSign(transaction) }} {{ formatCurrency(transaction.amount) }}
                </span>
              </button>
            </div>
          </div>

          <div v-if="hasMore" class="border-t border-border p-4 text-center">
            <button type="button" class="btn btn-outline h-9" :disabled="loadingMore" @click="loadMore">
              {{ loadingMore ? 'Chargement…' : `Charger plus (${loadedOffset} sur ${totalTransactions})` }}
            </button>
          </div>
        </div>
      </section>

      <aside class="card sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-hidden min-[1024px]:block">
        <TransactionDetail
            :transaction="selectedTransaction"
            :categories="categories"
            :accounts="accounts"
            :saving="isSavingDetail"
            @save="saveDetail"
            @delete="deleteTransaction"
            @magic="magicTransaction"
        />
      </aside>
    </div>

    <!-- Détail mobile -->
    <BottomSheet v-model="mobileSheetOpen" title="Détail" hide-header>
      <div v-if="selectedTransaction" class="max-h-[76dvh] overflow-hidden">
        <TransactionDetail
            :transaction="selectedTransaction"
            :categories="categories"
            :accounts="accounts"
            :saving="isSavingDetail"
            @save="saveDetail"
            @delete="deleteTransaction"
            @magic="magicTransaction"
        />
      </div>
    </BottomSheet>

    <!-- Bulk bar -->
    <div
        v-if="selectedIds.length"
        class="bottom-safe fixed left-1/2 z-40 flex w-[calc(100%-1.5rem)] max-w-3xl -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-border bg-popover px-3 py-2 shadow-xl md:bottom-6"
    >
      <span class="whitespace-nowrap text-sm text-foreground">{{ selectedIds.length }} sélectionnée{{ selectedIds.length > 1 ? 's' : '' }}</span>
      <span class="ml-auto flex items-center gap-1">
        <button type="button" class="btn btn-ghost h-11 px-2 text-[13px] text-negative hover:bg-destructive/10 sm:h-8" @click="bulkDelete">
          <Trash2 class="h-4 w-4" aria-hidden="true" />
          Supprimer
        </button>
        <button type="button" class="btn btn-ghost h-11 px-2 text-[13px] sm:h-8" @click="clearSelection">Annuler</button>
      </span>
    </div>

    <AppModal v-model="helpOpen" title="Raccourcis clavier" description="Parcourez et modifiez vos transactions sans quitter le clavier.">
      <dl class="divide-y divide-border text-sm">
        <div v-for="shortcut in shortcuts" :key="shortcut.keys" class="flex items-center justify-between gap-4 py-2">
          <dt class="text-muted-foreground">{{ shortcut.description }}</dt>
          <dd class="flex shrink-0 gap-1">
            <kbd v-for="key in shortcut.keys.split(' ')" :key="key" class="kbd">{{ key }}</kbd>
          </dd>
        </div>
      </dl>
      <p class="mt-3 text-[13px] text-muted-foreground">
        Les raccourcis sont désactivés pendant la saisie dans un champ.
      </p>
    </AppModal>

    <CsvImportModal
        v-model="importGuideOpen"
        :account-name="importAccount?.accountName ?? ''"
        :is-parsing="isParsing"
        @select-file="onSelectImportFile"
    />

    <TransactionModal
        v-model="showTransactionModal"
        :transaction="editingTransaction"
        @transaction-added="onTransactionSaved"
        @transaction-updated="onTransactionSaved"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import Papa from 'papaparse'
import { Keyboard, ListChecks, Plus, ReceiptText, Sparkles, Trash2, Upload } from 'lucide-vue-next'
import BottomSheet from '~/components/BottomSheet.vue'
import { useToast } from '~/composables/useToast'
import { formatCurrency, formatSignedCurrency } from '~/lib/format'
import { decodeCsvBuffer, transformCsvRow } from '~/lib/csvImport'
import { importInBatches } from '~/lib/importBatches'
import { apiErrorStatus, readAiErrorMessage } from '~/lib/aiErrors'
import {
  applyViewFilters,
  BUILTIN_TRANSACTION_VIEWS,
  countActiveFilters,
  filtersToQuery,
  filterTransactions,
  parseFiltersFromQuery,
} from '~/lib/transactionFilters'

useHead({ title: 'AirGap | Transactions' })
definePageMeta({ middleware: ['authenticated'] })

const route = useRoute()
const router = useRouter()
const dataVersion = useState('data-version', () => 0)
const { show } = useToast()
const pendingDeletes = new Map()

const transactions = ref([])
const { accounts } = await useAccounts()
const { categories } = await useCategories()
const totalTransactions = ref(0)
const loadedOffset = ref(0)
const loading = ref(true)
const loadingMore = ref(false)
const isParsing = ref(false)
const importProgress = ref(null)
const isPredictingAll = ref(false)
const isSavingDetail = ref(false)
const selectionMode = ref(false)

const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '')
const debouncedSearch = refDebounced(searchQuery, 300)
const filters = ref(parseFiltersFromQuery(route.query))
const customViews = ref([])
const accountFilter = ref(typeof route.query.account === 'string' && route.query.account ? route.query.account : 'all')
const selectedId = ref(null)
const selectedIds = ref([])
const activeIndex = ref(-1)
const helpOpen = ref(false)
const importGuideOpen = ref(false)
const mobileDetailOpen = ref(false)
const isSplitView = useMediaQuery('(min-width: 1024px)')
const mobileSheetOpen = computed({
  get: () => mobileDetailOpen.value && !isSplitView.value,
  set: (value) => {
    mobileDetailOpen.value = value
  },
})
const showTransactionModal = ref(false)
const editingTransaction = ref(null)
const fileInput = ref(null)

const VIEWS_STORAGE_KEY = 'airgap.transactionViews'
const PAGE_SIZE = 100
const ALL_PAGES_SIZE = 500
const MAX_ALL_PAGES = 20
// Un appel classify par lot de 200 lignes (déduplication côté serveur), puis
// application par PATCH bulk de 500 ids maximum.
const AI_CLASSIFY_BATCH_SIZE = 200
const BULK_UPDATE_MAX_IDS = 500

const allViews = computed(() => [...BUILTIN_TRANSACTION_VIEWS, ...customViews.value])
const activeAccounts = computed(() => accounts.value.filter((account) => !account.isArchived))
const uncategorizedCategoryIds = computed(() => new Set(
    categories.value
        .filter((category) => normalize(category.name) === 'non categorise')
        .map((category) => category.id)
))
const importAccount = computed(() => accountFilter.value !== 'all'
    ? accounts.value.find((account) => account.id === accountFilter.value)
    : activeAccounts.value[0])
const hasMore = computed(() => loadedOffset.value < totalTransactions.value)
const selectedTransaction = computed(() => transactions.value.find((transaction) => transaction.id === selectedId.value) ?? null)

const filteredTransactions = computed(() => filterTransactions(transactions.value, filters.value, debouncedSearch.value))

const groupedTransactions = computed(() => {
  const groups = new Map()
  for (const transaction of filteredTransactions.value) {
    const key = new Date(transaction.date).toISOString().slice(0, 10)
    if (!groups.has(key)) groups.set(key, { key, label: formatDayLabel(transaction.date), items: [], total: 0 })
    const group = groups.get(key)
    group.items.push(transaction)
    group.total += signedAmount(transaction)
  }
  return Array.from(groups.values()).sort((a, b) => (a.key < b.key ? 1 : -1))
})

const navigableTransactions = computed(() => groupedTransactions.value.flatMap((group) => group.items))
const activeRowId = computed(() => navigableTransactions.value[activeIndex.value]?.id ?? null)

const shortcuts = [
  { keys: 'j k', description: 'Transaction suivante / précédente' },
  { keys: '↓ ↑', description: 'Transaction suivante / précédente' },
  { keys: 'Entrée', description: 'Ouvrir le détail' },
  { keys: 'e', description: 'Éditer le détail' },
  { keys: 'x', description: 'Sélectionner pour supprimer' },
  { keys: 'Échap', description: 'Fermer le détail mobile' },
  { keys: '?', description: 'Afficher cette aide' },
  { keys: 'n', description: 'Nouvelle transaction' },
  { keys: '⌘K', description: 'Palette de commandes' },
]

watch(accountFilter, async () => {
  const query = { ...route.query }
  if (accountFilter.value === 'all') delete query.account
  else query.account = accountFilter.value
  await router.replace({ query })
  await loadTransactions()
  if (hasMore.value && (debouncedSearch.value.trim() || countActiveFilters(filters.value) > 0)) {
    await loadAllPages()
  }
})

watch(() => route.query.account, (value) => {
  const next = typeof value === 'string' && value ? value : 'all'
  if (next !== accountFilter.value) accountFilter.value = next
})

watch(() => route.query.tx, async (value) => {
  if (typeof value !== 'string' || !value) return
  let transaction = transactions.value.find((item) => item.id === value)
  if (!transaction && hasMore.value) {
    await loadAllPages()
    transaction = transactions.value.find((item) => item.id === value)
  }
  if (transaction) selectTransaction(transaction)
})

watch(dataVersion, () => loadTransactions())

watch(filters, syncQuery, { deep: true })
watch(debouncedSearch, syncQuery)
watch([filters, debouncedSearch], () => {
  activeIndex.value = -1
  const visible = new Set(filteredTransactions.value.map((transaction) => transaction.id))
  selectedIds.value = selectedIds.value.filter((id) => visible.has(id))
  if (selectedId.value && !visible.has(selectedId.value)) {
    selectedId.value = null
    mobileDetailOpen.value = false
  }

  // La recherche et les filtres s'appliquent côté client (descriptions chiffrées),
  // il faut donc charger les pages restantes pour ne pas ignorer de résultats.
  if (hasMore.value && (debouncedSearch.value.trim() || countActiveFilters(filters.value) > 0)) {
    void loadAllPages()
  }
}, { deep: true })

async function syncQuery() {
  const query = { ...route.query }
  delete query.type
  delete query.period
  delete query.from
  delete query.to
  delete query.category
  delete query.min
  delete query.max
  Object.assign(query, filtersToQuery(filters.value))

  const value = debouncedSearch.value.trim()
  if (value) query.q = value
  else delete query.q

  await router.replace({ query })
}

function applyView(view) {
  filters.value = applyViewFilters(view)
  searchQuery.value = ''
  clearSelection()
}

function saveView(name) {
  const view = {
    id: globalThis.crypto?.randomUUID?.() ?? `view-${Date.now()}`,
    name,
    filters: { ...filters.value, categoryIds: [...filters.value.categoryIds] },
  }
  customViews.value = [...customViews.value, view].slice(-20)
  persistViews()
  show('Vue enregistrée.', { tone: 'positive' })
}

function deleteView(view) {
  customViews.value = customViews.value.filter((item) => item.id !== view.id)
  persistViews()
  show('Vue supprimée.')
}

function persistViews() {
  try {
    localStorage.setItem(VIEWS_STORAGE_KEY, JSON.stringify(customViews.value))
  } catch {
    show('Impossible d’enregistrer la vue dans ce navigateur.', { tone: 'negative' })
  }
}

function loadViews() {
  try {
    const stored = JSON.parse(localStorage.getItem(VIEWS_STORAGE_KEY) || '[]')
    if (!Array.isArray(stored)) return
    customViews.value = stored.filter((view) =>
        view && typeof view.id === 'string' && typeof view.name === 'string' && view.filters && typeof view.filters === 'object'
    )
  } catch {
    customViews.value = []
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  loadViews()
  await loadTransactions()

  if (hasMore.value && (debouncedSearch.value.trim() || countActiveFilters(filters.value) > 0)) {
    await loadAllPages()
  }

  const requested = typeof route.query.tx === 'string' ? route.query.tx : null
  if (requested) {
    let transaction = transactions.value.find((item) => item.id === requested)
    if (!transaction && hasMore.value) {
      await loadAllPages()
      transaction = transactions.value.find((item) => item.id === requested)
    }
    if (transaction) selectTransaction(transaction)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})

async function loadTransactions({ append = false, pageSize = PAGE_SIZE } = {}) {
  const offset = append ? loadedOffset.value : 0
  const limit = append
      ? pageSize
      : Math.max(PAGE_SIZE, Math.min(loadedOffset.value, ALL_PAGES_SIZE))

  try {
    if (append) loadingMore.value = true
    else loading.value = true

    const params = new URLSearchParams({ limit: String(limit) })
    if (offset) params.set('offset', String(offset))
    if (accountFilter.value !== 'all') params.set('accountId', accountFilter.value)

    const response = await $fetch(`/api/transactions?${params.toString()}`)
    const rows = (response.transactions || []).map((transaction) => ({
      ...transaction,
      category: transaction.category?.name || '',
      categoryId: transaction.category?.id ?? null,
      amount: Number(transaction.amount),
    }))

    transactions.value = append ? [...transactions.value, ...rows] : rows
    loadedOffset.value = offset + rows.length
    totalTransactions.value = typeof response.total === 'number' ? response.total : transactions.value.length
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

async function loadMore() {
  if (loadingMore.value || !hasMore.value) return
  await loadTransactions({ append: true })
}

let loadingAllPages = false

async function loadAllPages() {
  if (loadingAllPages) return
  loadingAllPages = true
  try {
    let guard = 0
    while (hasMore.value && guard < MAX_ALL_PAGES) {
      await loadTransactions({ append: true, pageSize: ALL_PAGES_SIZE })
      guard++
    }
  } finally {
    loadingAllPages = false
  }
}

function selectTransaction(transaction) {
  selectedId.value = transaction.id
  mobileDetailOpen.value = true
  const index = navigableTransactions.value.findIndex((item) => item.id === transaction.id)
  if (index >= 0) activeIndex.value = index

  if (route.query.tx) {
    const query = { ...route.query }
    delete query.tx
    router.replace({ query })
  }
}

function onRowClick(transaction) {
  if (selectionMode.value) {
    toggleSelection(transaction.id)
    return
  }
  selectTransaction(transaction)
}

function toggleSelectionMode() {
  if (selectionMode.value) {
    clearSelection()
    return
  }
  selectionMode.value = true
}

function scrollActiveIntoView() {
  nextTick(() => {
    const id = activeRowId.value
    if (!id) return
    document.querySelector(`[data-transaction-row="${id}"]`)?.scrollIntoView({ block: 'nearest' })
  })
}

function moveActive(delta) {
  const total = navigableTransactions.value.length
  if (!total) return

  const next = activeIndex.value < 0
      ? (delta > 0 ? 0 : total - 1)
      : Math.min(total - 1, Math.max(0, activeIndex.value + delta))

  activeIndex.value = next
  selectedId.value = navigableTransactions.value[next].id
  scrollActiveIntoView()
}

function openActive() {
  const transaction = navigableTransactions.value[activeIndex.value]
  if (transaction) selectTransaction(transaction)
}

async function editActive() {
  if (activeIndex.value < 0) moveActive(1)
  if (!navigableTransactions.value[activeIndex.value]) return

  openActive()
  await nextTick()
  const fields = Array.from(document.querySelectorAll('#detail-description'))
  const visible = fields.find((element) => element.offsetParent !== null)
  visible?.focus()
}

function toggleActiveSelection() {
  const transaction = navigableTransactions.value[activeIndex.value]
  if (!transaction) return
  selectionMode.value = true
  toggleSelection(transaction.id)
}

function isTypingTarget(target) {
  if (!target) return false
  return target.tagName === 'INPUT'
      || target.tagName === 'TEXTAREA'
      || target.tagName === 'SELECT'
      || target.isContentEditable
}

function onKeydown(event) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
  if (isTypingTarget(event.target)) return
  if (showTransactionModal.value || helpOpen.value) return
  if (document.querySelector('[role="dialog"]')) return

  if (event.key === 'Escape' && selectionMode.value) {
    clearSelection()
    event.preventDefault()
    return
  }

  if (event.key === 'Escape' && mobileDetailOpen.value) {
    mobileDetailOpen.value = false
    event.preventDefault()
    return
  }

  if (event.key === '?') {
    helpOpen.value = true
    event.preventDefault()
    return
  }

  if (!navigableTransactions.value.length) return

  if (event.key === 'Enter' && event.target?.closest?.('button, a, [role="button"]')) return

  if (event.key === 'j' || event.key === 'ArrowDown') moveActive(1)
  else if (event.key === 'k' || event.key === 'ArrowUp') moveActive(-1)
  else if (event.key === 'Enter') openActive()
  else if (event.key === 'x') toggleActiveSelection()
  else if (event.key === 'e') editActive()
  else return

  event.preventDefault()
}

function toggleSelection(id) {
  selectedIds.value = selectedIds.value.includes(id)
      ? selectedIds.value.filter((value) => value !== id)
      : [...selectedIds.value, id]
}

function clearSelection() {
  selectedIds.value = []
  selectionMode.value = false
}

function openCreate() {
  editingTransaction.value = null
  showTransactionModal.value = true
}

async function onTransactionSaved(payload) {
  if (!payload?.keepOpen) {
    showTransactionModal.value = false
  }
  await loadTransactions()
  refreshNuxtData('overview-transactions')
  refreshNuxtData('dashboard')
}

async function saveDetail(payload) {
  if (!selectedTransaction.value) return
  try {
    isSavingDetail.value = true
    await $fetch(`/api/transactions/${selectedTransaction.value.id}`, { method: 'PATCH', body: payload })
    await loadTransactions()
    show('Transaction mise à jour.', { tone: 'positive' })
  } catch (error) {
    show(error?.data?.statusMessage || 'Impossible de mettre à jour la transaction.', { tone: 'negative' })
  } finally {
    isSavingDetail.value = false
  }
}

function deleteTransaction(transaction) {
  const removedIds = transaction.transferId
      ? transactions.value
          .filter((item) => item.transferId === transaction.transferId)
          .map((item) => item.id)
      : [transaction.id]

  transactions.value = transactions.value.filter((item) => !removedIds.includes(item.id))
  selectedIds.value = selectedIds.value.filter((id) => !removedIds.includes(id))
  if (selectedId.value && removedIds.includes(selectedId.value)) {
    selectedId.value = null
    mobileDetailOpen.value = false
  }

  const timer = setTimeout(async () => {
    pendingDeletes.delete(transaction.id)
    try {
      await $fetch(`/api/transactions/${transaction.id}`, { method: 'DELETE' })
      refreshNuxtData('overview-transactions')
      refreshNuxtData('dashboard')
    } catch {
      show('Impossible de supprimer cette transaction.', { tone: 'negative' })
      await loadTransactions()
    }
  }, 5000)
  pendingDeletes.set(transaction.id, timer)

  show(isTransfer(transaction) ? 'Virement supprimé.' : 'Transaction supprimée.', {
    duration: 5000,
    action: {
      label: 'Annuler',
      onClick: () => {
        const pending = pendingDeletes.get(transaction.id)
        if (pending) clearTimeout(pending)
        pendingDeletes.delete(transaction.id)
        dataVersion.value++
        show('Suppression annulée.', { tone: 'positive' })
      },
    },
  })
}

function bulkDelete() {
  if (!selectedIds.value.length) return
  const ids = [...selectedIds.value]
  transactions.value = transactions.value.filter((transaction) => !ids.includes(transaction.id))
  clearSelection()
  if (selectedId.value && ids.includes(selectedId.value)) {
    selectedId.value = null
    mobileDetailOpen.value = false
  }

  const timers = ids.map((id) => setTimeout(async () => {
    pendingDeletes.delete(id)
    try {
      await $fetch(`/api/transactions/${id}`, { method: 'DELETE' })
    } catch {
      /* on continue */
    }
    refreshNuxtData('overview-transactions')
    refreshNuxtData('dashboard')
  }, 5000))
  ids.forEach((id, index) => pendingDeletes.set(id, timers[index]))

  show(`${ids.length} transaction(s) supprimée(s).`, {
    duration: 5000,
    action: {
      label: 'Annuler',
      onClick: () => {
        timers.forEach((timer) => clearTimeout(timer))
        ids.forEach((id) => pendingDeletes.delete(id))
        dataVersion.value++
        show('Suppression annulée.', { tone: 'positive' })
      },
    },
  })
}

function onSelectImportFile() {
  importGuideOpen.value = false
  fileInput.value?.click()
}

function onFileSelected(event) {
  const file = event.target.files?.[0]
  if (file) handleFileUpload(file)
  event.target.value = ''
}

async function handleFileUpload(file) {
  const targetAccount = accountFilter.value !== 'all'
      ? accountFilter.value
      : activeAccounts.value[0]?.id

  if (!targetAccount) {
    notify('Sélectionnez un compte avant d’importer un CSV.', 'negative')
    return
  }

  isParsing.value = true
  try {
    const results = await parseCSV(file)
    const formatted = []
    let ignored = 0

    for (const row of results.data) {
      const result = transformCsvRow(row, targetAccount)
      if (result.ok) formatted.push(result.transaction)
      else ignored++
    }

    if (!formatted.length) {
      notify('Aucune ligne exploitable dans ce fichier.', 'negative')
      return
    }

    await saveImported(formatted, ignored)
  } catch (error) {
    notify(`Erreur d’import : ${error?.message || 'fichier invalide'}`, 'negative')
  } finally {
    isParsing.value = false
    importProgress.value = null
  }
}

function parseCSV(file) {
  return file.arrayBuffer().then((buffer) => {
    const { text } = decodeCsvBuffer(buffer)
    return new Promise((resolve, reject) => {
      Papa.parse(text, {
        header: true,
        skipEmptyLines: true,
        worker: false,
        complete: resolve,
        error: reject,
      })
    })
  })
}

async function saveImported(data, preSkipped = 0) {
  if (!data?.length) return

  const summary = await importInBatches(data, {
    classify: async (batch) => {
      const response = await $fetch('/api/transactions/classify', {
        method: 'POST',
        body: { transactions: batch }
      })
      return response.transactions
    },
    save: (batch) => $fetch('/api/transactions/import', {
      method: 'POST',
      body: { transactions: batch }
    }),
    onProgress: (done, total) => {
      importProgress.value = { done, total }
    },
  })

  await loadTransactions()

  const skipped = summary.skipped + preSkipped
  const parts = [`${summary.imported} transaction(s) importée(s).`]
  if (skipped) parts.push(`${skipped} ignorée(s).`)
  if (summary.failedBatches) parts.push(`${summary.failedBatches} lot(s) en échec.`)
  notify(parts.join(' '), summary.failedBatches ? (summary.imported ? 'default' : 'negative') : 'positive')

  if (summary.failedBatches) {
    console.error('Import CSV partiel : certains lots ont échoué.', summary.errors)
  }
}

async function predictAllTransactions() {
  if (!transactions.value.length) return

  const candidates = transactions.value.filter((transaction) => isUncategorized(transaction) && !isTransfer(transaction))
  if (!candidates.length) {
    notify('Toutes les transactions affichées sont déjà catégorisées.', 'positive')
    return
  }

  isPredictingAll.value = true
  let updated = 0
  let stopMessage = null
  try {
    for (let i = 0; i < candidates.length; i += AI_CLASSIFY_BATCH_SIZE) {
      const batch = candidates.slice(i, i + AI_CLASSIFY_BATCH_SIZE)
      let response
      try {
        response = await $fetch('/api/transactions/classify', {
          method: 'POST',
          body: {
            transactions: batch.map((transaction) => ({
              id: transaction.id,
              description: transaction.description || '',
              amount: Number(transaction.amount ?? 0),
              typeTransaction: transaction.typeTransaction,
            })),
          },
        })
      } catch (error) {
        stopMessage = readAiErrorMessage(error)
        break
      }

      if (response?.aiEnabled === false) {
        stopMessage = 'Le service de prédiction IA est désactivé.'
        break
      }

      const idsByCategory = new Map()
      for (const item of response?.transactions || []) {
        if (!item?.selectedCategoryId || !item?.id) continue
        // Une prédiction « Non catégorisé » n'apporte rien : on la compte comme
        // sans correspondance plutôt que de la réappliquer à chaque passage.
        if (uncategorizedCategoryIds.value.has(item.selectedCategoryId)) continue
        const ids = idsByCategory.get(item.selectedCategoryId) || []
        ids.push(item.id)
        idsByCategory.set(item.selectedCategoryId, ids)
      }

      try {
        for (const [categoryId, ids] of idsByCategory) {
          for (let j = 0; j < ids.length; j += BULK_UPDATE_MAX_IDS) {
            const chunk = ids.slice(j, j + BULK_UPDATE_MAX_IDS)
            await $fetch('/api/transactions/bulk', {
              method: 'PATCH',
              body: { action: 'category', ids: chunk, categoryId },
            })
            updated += chunk.length
          }
        }
      } catch (error) {
        stopMessage = readAiErrorMessage(error)
        break
      }
    }

    await loadTransactions()
    refreshNuxtData('overview-transactions')
    refreshNuxtData('dashboard')

    if (stopMessage) {
      notify(updated ? `${updated} transaction(s) catégorisée(s). ${stopMessage}` : stopMessage, 'negative')
    } else if (updated) {
      const remaining = candidates.length - updated
      notify(
          remaining
              ? `${updated} transaction(s) catégorisée(s), ${remaining} sans correspondance.`
              : `${updated} transaction(s) catégorisée(s).`,
          'positive'
      )
    } else {
      notify('Aucune catégorie n’a pu être déduite.')
    }
  } finally {
    isPredictingAll.value = false
  }
}

async function magicTransaction(transaction) {
  const result = await categorize(transaction)
  if (result.ok) {
    await loadTransactions()
    notify('Catégorie mise à jour.', 'positive')
  } else {
    notify(result.message || 'Aucune catégorie n’a pu être déduite.', result.reason === 'no-match' ? 'default' : 'negative')
  }
}

async function categorize(transaction) {
  try {
    const prediction = await $fetch('/api/transactions/predict', {
      method: 'POST',
      body: { libelle: transaction.description || '', montant: Number(transaction.amount ?? 0) }
    })
    const name = prediction?.categorie || prediction?.category || prediction?.categoryName || prediction?.nomCategorie
    if (!name) return { ok: false, reason: 'no-match' }

    const wantedType = transaction.typeTransaction === 'revenu' ? 'revenu' : 'depense'
    const category = findCategoryForPrediction(categories.value, name, wantedType)
    if (!category) return { ok: false, reason: 'no-match' }

    await $fetch(`/api/transactions/${transaction.id}`, {
      method: 'PATCH',
      body: { categoryId: category.id, typeTransaction: wantedType }
    })
    return { ok: true }
  } catch (error) {
    const status = apiErrorStatus(error)

    if (status === 429) {
      return { ok: false, reason: 'rate-limited', message: readAiErrorMessage(error) }
    }
    if (status === 502) {
      return { ok: false, reason: 'ai-unavailable', message: readAiErrorMessage(error) }
    }
    if (status === 503) {
      return { ok: false, reason: 'ai-disabled', message: readAiErrorMessage(error) }
    }

    return { ok: false, reason: 'error', message: readAiErrorMessage(error) }
  }
}

function normalize(value = '') {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function findCategoryForPrediction(allCategories, predictedName, typeTransaction) {
  const wantedType = typeTransaction === 'revenu' ? 'revenu' : 'depense'
  const prediction = normalize(predictedName)

  const exact = allCategories.find((category) =>
      normalize(category.name) === prediction
      && (category.typeTransaction === wantedType || category.typeTransaction === 'non_categorise')
  )
  if (exact) return exact

  return allCategories.find((category) => {
    const tokens = normalize(category.name).split(/\s+/).filter(Boolean)
    const predictionTokens = prediction.split(/\s+/).filter(Boolean)
    if (!tokens.length || !predictionTokens.length) return false
    const overlap = predictionTokens.filter((token) => tokens.includes(token)).length
    return overlap > 0 && (category.typeTransaction === wantedType || category.typeTransaction === 'non_categorise')
  }) || null
}

function notify(message, tone = 'default') {
  show(message, { tone })
}

const isIncome = (transaction) => transaction.typeTransaction === 'revenu'
const isTransfer = (transaction) => transaction.typeTransaction === 'transfert'
const isIncomingTransfer = (transaction) => isTransfer(transaction) && transaction.transferDirection === 'in'
const isUncategorized = (transaction) => !transaction.categoryId || uncategorizedCategoryIds.value.has(transaction.categoryId)

function signedAmount(transaction) {
  const amount = Number(transaction.amount) || 0
  if (isTransfer(transaction)) return isIncomingTransfer(transaction) ? amount : -amount
  return isIncome(transaction) ? amount : -amount
}

function rowSign(transaction) {
  return signedAmount(transaction) >= 0 ? '+' : '-'
}

function rowTone(transaction) {
  if (isTransfer(transaction)) return 'text-muted-foreground'
  return isIncome(transaction) ? 'text-positive' : 'text-negative'
}

function rowSubtitle(transaction) {
  if (isTransfer(transaction)) {
    const direction = isIncomingTransfer(transaction) ? 'Virement depuis' : 'Virement vers'
    return `${direction} ${transaction.transferAccountName || '—'} · ${transaction.accountName || '—'}`
  }
  return `${transaction.category || 'Sans catégorie'} · ${transaction.accountName || '—'}`
}

function formatDayLabel(value) {
  const date = new Date(value)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Aujourd’hui'
  if (date.toDateString() === yesterday.toDateString()) return 'Hier'
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
}
</script>
