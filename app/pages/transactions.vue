<template>
  <div>
    <PageHeader title="Transactions" description="Recherchez, filtrez et ajustez vos mouvements.">
      <template #actions>
        <input ref="fileInput" type="file" accept=".csv" class="hidden" aria-label="Importer un fichier CSV" @change="onFileSelected">
        <button
            type="button"
            class="btn btn-ghost h-9"
            :disabled="isPredictingAll"
            title="Catégoriser toutes les transactions avec l'IA"
            aria-label="Catégoriser toutes les transactions avec l'IA"
            @click="predictAllTransactions"
        >
          <Sparkles class="h-4 w-4" />
        </button>
        <button type="button" class="btn btn-outline h-9" :disabled="isParsing" @click="fileInput?.click()">
          <Upload class="h-4 w-4" />
          <span class="hidden sm:inline">{{ isParsing ? 'Import…' : 'Importer' }}</span>
        </button>
        <button type="button" class="btn btn-primary h-9" @click="openCreate">
          <Plus class="h-4 w-4" />
          Nouvelle transaction
        </button>
      </template>
    </PageHeader>

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div class="relative min-w-[200px] flex-1">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
            v-model="searchQuery"
            type="search"
            class="input-base pl-9"
            placeholder="Rechercher…"
            aria-label="Rechercher une transaction"
        >
      </div>

      <div class="flex shrink-0 gap-1 rounded-lg border border-border bg-muted p-1">
        <button
            v-for="filter in typeFilters"
            :key="filter.value"
            type="button"
            class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
            :class="typeFilter === filter.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
            @click="typeFilter = filter.value"
        >
          {{ filter.label }}
        </button>
      </div>

      <div class="w-full shrink-0 sm:w-44">
        <Select :model-value="accountFilter" @update:model-value="accountFilter = $event">
          <SelectTrigger class="w-full" aria-label="Filtrer par compte">
            <SelectValue placeholder="Tous les comptes" />
          </SelectTrigger>
          <SelectContent class="bg-popover">
            <SelectItem value="all" class="cursor-pointer">Tous les comptes</SelectItem>
            <SelectItem v-for="account in activeAccounts" :key="account.id" :value="account.id" class="cursor-pointer">
              {{ account.accountName }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_340px] md:items-start">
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
            <Plus class="h-4 w-4" />
            Nouvelle transaction
          </button>
        </EmptyState>

        <div v-else>
          <div v-for="group in groupedTransactions" :key="group.key">
            <div class="sticky top-14 z-10 flex items-center justify-between border-b border-border bg-card/95 px-4 py-2 backdrop-blur">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{{ group.label }}</span>
              <span class="text-[11px] tabular-nums text-muted-foreground">{{ formatSignedCurrency(group.total) }}</span>
            </div>

            <div
                v-for="transaction in group.items"
                :key="transaction.id"
                class="row group cursor-pointer border-b border-border last:border-0"
                :class="selectedId === transaction.id ? 'bg-accent' : ''"
            >
              <input
                  type="checkbox"
                  class="h-4 w-4 shrink-0 cursor-pointer appearance-none rounded border border-border bg-card transition-colors checked:border-primary checked:bg-primary"
                  :checked="selectedIds.includes(transaction.id)"
                  :aria-label="`Sélectionner ${transaction.description}`"
                  @click.stop
                  @change="toggleSelection(transaction.id)"
              >

              <button type="button" class="flex min-w-0 flex-1 items-center gap-3 text-left" @click="selectTransaction(transaction)">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-foreground">{{ transaction.description }}</p>
                  <p class="truncate text-xs text-muted-foreground">
                    {{ transaction.category || 'Sans catégorie' }} · {{ transaction.accountName || '—' }}
                  </p>
                </div>
                <span class="shrink-0 text-sm font-medium tabular-nums" :class="isIncome(transaction) ? 'text-positive' : 'text-negative'">
                  {{ isIncome(transaction) ? '+' : '-' }} {{ formatCurrency(transaction.amount) }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <aside class="card sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-hidden md:block">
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

    <!-- Detail mobile -->
    <div v-if="mobileDetailOpen && selectedTransaction" class="fixed inset-0 z-50 flex items-end bg-black/40 backdrop-blur-sm md:hidden" @click.self="mobileDetailOpen = false">
      <div class="max-h-[88vh] w-full overflow-hidden rounded-t-2xl border-t border-border bg-card">
        <div class="flex items-center justify-between border-b border-border px-4 py-3">
          <span class="text-sm font-medium">Détail</span>
          <button type="button" class="btn btn-ghost h-8 px-2" @click="mobileDetailOpen = false">Fermer</button>
        </div>
        <div class="max-h-[76vh] overflow-hidden">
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
      </div>
    </div>

    <!-- Bulk bar -->
    <div
        v-if="selectedIds.length"
        class="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-border bg-popover px-3 py-2 shadow-xl md:bottom-6"
    >
      <span class="whitespace-nowrap text-sm text-foreground">{{ selectedIds.length }} sélectionnée{{ selectedIds.length > 1 ? 's' : '' }}</span>
      <span class="h-4 w-px bg-border" />
      <button type="button" class="btn btn-ghost h-8 px-2 text-[13px] text-negative hover:bg-destructive/10" @click="bulkDelete">
        <Trash2 class="h-4 w-4" />
        Supprimer
      </button>
      <button type="button" class="btn btn-ghost h-8 px-2 text-[13px]" @click="clearSelection">Annuler</button>
    </div>

    <!-- Toast -->
    <div v-if="notice" class="fixed bottom-24 right-4 z-50 max-w-xs rounded-lg border border-border bg-popover px-4 py-3 text-sm text-foreground shadow-xl md:bottom-6">
      {{ notice }}
    </div>

    <TransactionModal
        v-model="showTransactionModal"
        :transaction="editingTransaction"
        @transaction-added="onTransactionSaved"
        @transaction-updated="onTransactionSaved"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import Papa from 'papaparse'
import { Plus, ReceiptText, Search, Sparkles, Trash2, Upload } from 'lucide-vue-next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'

useHead({ title: 'AirGap | Transactions' })
definePageMeta({ middleware: ['authenticated'] })

const route = useRoute()
const router = useRouter()
const dataVersion = useState('data-version', () => 0)

const transactions = ref([])
const accounts = ref([])
const categories = ref([])
const loading = ref(true)
const isParsing = ref(false)
const isPredictingAll = ref(false)
const isSavingDetail = ref(false)
const notice = ref('')

const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '')
const typeFilter = ref('all')
const accountFilter = ref(typeof route.query.account === 'string' && route.query.account ? route.query.account : 'all')
const selectedId = ref(null)
const selectedIds = ref([])
const mobileDetailOpen = ref(false)
const showTransactionModal = ref(false)
const editingTransaction = ref(null)
const fileInput = ref(null)

const typeFilters = [
  { value: 'all', label: 'Tout' },
  { value: 'revenu', label: 'Revenus' },
  { value: 'depense', label: 'Dépenses' },
]

const activeAccounts = computed(() => accounts.value.filter((account) => !account.isArchived))
const selectedTransaction = computed(() => transactions.value.find((transaction) => transaction.id === selectedId.value) ?? null)

const filteredTransactions = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return transactions.value.filter((transaction) => {
    if (typeFilter.value !== 'all' && transaction.typeTransaction !== typeFilter.value) return false
    if (!query) return true
    return [transaction.description, transaction.category, transaction.accountName]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query))
  })
})

const groupedTransactions = computed(() => {
  const groups = new Map()
  for (const transaction of filteredTransactions.value) {
    const key = new Date(transaction.date).toISOString().slice(0, 10)
    if (!groups.has(key)) groups.set(key, { key, label: formatDayLabel(transaction.date), items: [], total: 0 })
    const group = groups.get(key)
    group.items.push(transaction)
    group.total += isIncome(transaction) ? Number(transaction.amount) : -Number(transaction.amount)
  }
  return Array.from(groups.values()).sort((a, b) => (a.key < b.key ? 1 : -1))
})

watch(accountFilter, async () => {
  const query = { ...route.query }
  if (accountFilter.value === 'all') delete query.account
  else query.account = accountFilter.value
  await router.replace({ query })
  await loadTransactions()
})

watch(() => route.query.account, (value) => {
  const next = typeof value === 'string' && value ? value : 'all'
  if (next !== accountFilter.value) accountFilter.value = next
})

watch(dataVersion, () => loadTransactions())

onMounted(async () => {
  await Promise.all([loadAccounts(), loadCategories()])
  await loadTransactions()
})

async function loadAccounts() {
  const response = await $fetch('/api/accounts')
  accounts.value = response.accounts || []
}

async function loadCategories() {
  const response = await $fetch('/api/categories')
  categories.value = response.categories || response || []
}

async function loadTransactions() {
  try {
    loading.value = true
    const query = accountFilter.value !== 'all' ? `?accountId=${encodeURIComponent(accountFilter.value)}` : ''
    const response = await $fetch(`/api/transactions${query}`)
    transactions.value = (response.transactions || []).map((transaction) => ({
      ...transaction,
      category: transaction.category?.name || '',
      categoryId: transaction.category?.id ?? null,
      amount: Number(transaction.amount),
    }))
  } finally {
    loading.value = false
  }
}

function selectTransaction(transaction) {
  selectedId.value = transaction.id
  mobileDetailOpen.value = true
}

function toggleSelection(id) {
  selectedIds.value = selectedIds.value.includes(id)
      ? selectedIds.value.filter((value) => value !== id)
      : [...selectedIds.value, id]
}

function clearSelection() {
  selectedIds.value = []
}

function openCreate() {
  editingTransaction.value = null
  showTransactionModal.value = true
}

async function onTransactionSaved() {
  showTransactionModal.value = false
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
    notify('Transaction mise à jour.')
  } catch (error) {
    notify(error?.data?.statusMessage || 'Impossible de mettre à jour la transaction.')
  } finally {
    isSavingDetail.value = false
  }
}

async function deleteTransaction(transaction) {
  if (!confirm(`Supprimer « ${transaction.description} » ?`)) return
  try {
    await $fetch(`/api/transactions/${transaction.id}`, { method: 'DELETE' })
    transactions.value = transactions.value.filter((item) => item.id !== transaction.id)
    selectedIds.value = selectedIds.value.filter((id) => id !== transaction.id)
    if (selectedId.value === transaction.id) {
      selectedId.value = null
      mobileDetailOpen.value = false
    }
    notify('Transaction supprimée.')
  } catch {
    notify('Impossible de supprimer cette transaction.')
  }
}

async function bulkDelete() {
  if (!selectedIds.value.length) return
  if (!confirm(`Supprimer ${selectedIds.value.length} transaction(s) ?`)) return
  const ids = [...selectedIds.value]
  for (const id of ids) {
    try {
      await $fetch(`/api/transactions/${id}`, { method: 'DELETE' })
    } catch {
      /* on continue */
    }
  }
  transactions.value = transactions.value.filter((transaction) => !ids.includes(transaction.id))
  clearSelection()
  if (selectedId.value && ids.includes(selectedId.value)) selectedId.value = null
  notify(`${ids.length} transaction(s) supprimée(s).`)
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
    notify('Sélectionnez un compte avant d’importer un CSV.')
    return
  }

  isParsing.value = true
  try {
    const results = await parseCSV(file)
    const formatted = results.data
        .filter((row) => Object.keys(row).some((key) =>
            key.toLowerCase().includes('montant')
            || key.toLowerCase().includes('amount')
            || key.toLowerCase().includes('solde')
        ))
        .map((row) => transformCSVRow(row, targetAccount))

    if (!formatted.length) {
      notify('Aucune ligne exploitable dans ce fichier.')
      return
    }

    const response = await $fetch('/api/transactions/classify', {
      method: 'POST',
      body: { transactions: formatted }
    })
    await saveImported(response.transactions)
  } catch (error) {
    notify(`Erreur d’import : ${error?.message || 'fichier invalide'}`)
  } finally {
    isParsing.value = false
  }
}

function parseCSV(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      encoding: 'ISO-8859-1',
      worker: false,
      complete: resolve,
      error: reject,
    })
  })
}

function transformCSVRow(row, accountId) {
  const keys = Object.keys(row)
  const amountKey = keys.find((key) => key.toLowerCase().includes('montant') || key.toLowerCase().includes('amount'))
  const dateKey = keys.find((key) => key.toLowerCase().includes('date') && !key.toLowerCase().includes('valeur'))
  const descriptionKey = keys.find((key) => key.toLowerCase().includes('libell') || key.toLowerCase().includes('label'))

  const rawAmount = row[amountKey]
  const amount = typeof rawAmount === 'string'
      ? Number.parseFloat(rawAmount.replaceAll(/\s/g, '').replace(',', '.'))
      : Number(rawAmount)

  let date = new Date()
  if (dateKey && row[dateKey]) {
    const value = row[dateKey]
    date = value.includes('/') ? new Date(value.split('/').reverse().join('-')) : new Date(value)
  }

  return {
    date,
    description: descriptionKey ? (row[descriptionKey] || 'Import CSV') : 'Import CSV',
    amount,
    accountId,
    selectedCategoryId: null,
    status: 'missing_category',
  }
}

async function saveImported(data) {
  if (!data?.length) return
  const response = await $fetch('/api/transactions/import', {
    method: 'POST',
    body: { transactions: data }
  })
  await loadTransactions()
  notify(`${response.count} transaction(s) importée(s).`)
}

async function predictAllTransactions() {
  if (!transactions.value.length) return
  isPredictingAll.value = true
  let updated = 0
  try {
    for (let i = 0; i < transactions.value.length; i += 3) {
      const batch = transactions.value.slice(i, i + 3)
      await Promise.all(batch.map(async (transaction) => {
        const ok = await categorize(transaction)
        if (ok) updated++
      }))
    }
    await loadTransactions()
    notify(updated ? `${updated} transaction(s) catégorisée(s).` : 'Aucune catégorie n’a pu être déduite.')
  } finally {
    isPredictingAll.value = false
  }
}

async function magicTransaction(transaction) {
  const ok = await categorize(transaction)
  if (ok) {
    await loadTransactions()
    notify('Catégorie mise à jour.')
  } else {
    notify('Aucune catégorie n’a pu être déduite.')
  }
}

async function categorize(transaction) {
  try {
    const prediction = await $fetch('/api/transactions/predict', {
      method: 'POST',
      body: { libelle: transaction.description || '', montant: Number(transaction.amount ?? 0) }
    })
    const name = prediction?.categorie || prediction?.category || prediction?.categoryName || prediction?.nomCategorie
    if (!name) return false

    const wantedType = transaction.typeTransaction === 'revenu' ? 'revenu' : 'depense'
    const category = findCategoryForPrediction(categories.value, name, wantedType)
    if (!category) return false

    await $fetch(`/api/transactions/${transaction.id}`, {
      method: 'PATCH',
      body: { categoryId: category.id, typeTransaction: wantedType }
    })
    return true
  } catch {
    return false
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

function notify(message) {
  notice.value = message
  setTimeout(() => {
    if (notice.value === message) notice.value = ''
  }, 4000)
}

const isIncome = (transaction) => transaction.typeTransaction === 'revenu'
const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0)
const formatSignedCurrency = (value) => `${value >= 0 ? '+' : '-'} ${formatCurrency(Math.abs(value))}`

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
