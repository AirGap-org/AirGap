<template>
  <div>
    <PageHeader
        title="Vue d'ensemble"
        description="Votre situation financière, sans bruit."
    >
      <template #actions>
        <div class="w-full sm:w-52">
          <Select :model-value="accountId" @update:model-value="accountId = $event">
            <SelectTrigger class="w-full" aria-label="Filtrer par compte">
              <SelectValue placeholder="Tous les comptes" />
            </SelectTrigger>
            <SelectContent class="bg-popover">
              <SelectItem value="all" class="cursor-pointer">Tous les comptes</SelectItem>
              <SelectItem
                  v-for="account in activeAccounts"
                  :key="account.id"
                  :value="account.id"
                  class="cursor-pointer"
              >
                {{ account.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </template>
    </PageHeader>

    <div class="grid gap-4 lg:grid-cols-3">
      <section class="card p-6 lg:col-span-2">
        <p class="stat-label">{{ netWorthLabel }}</p>
        <div v-if="loading" class="mt-2 h-10 w-48 animate-pulse rounded-md bg-muted" />
        <p v-else class="mt-1 text-4xl font-semibold tracking-tight tabular-nums text-foreground">
          {{ formatCurrency(balance) }}
        </p>

        <div v-if="!loading && balanceChange !== null" class="mt-2 flex items-center gap-2 text-[13px] text-muted-foreground">
          <span class="delta" :class="balanceChange >= 0 ? 'text-positive' : 'text-negative'">
            {{ formatPercent(balanceChange) }}
          </span>
          <span>vs mois dernier</span>
        </div>

        <div class="mt-6 divide-y divide-border border-t border-border">
          <button
              v-for="account in accounts"
              :key="account.id"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-foreground"
              :class="accountId === account.id ? 'text-foreground' : 'text-muted-foreground'"
              @click="accountId = account.id"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="accountId === account.id ? 'bg-primary' : 'bg-border'" />
              <span class="truncate text-sm">{{ account.name }}</span>
            </span>
            <span class="shrink-0 text-sm font-medium tabular-nums">{{ formatCurrency(account.currentBalance) }}</span>
          </button>
        </div>
      </section>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <section class="card p-5">
          <p class="stat-label">Revenus ce mois</p>
          <p class="stat-value mt-1">{{ formatCurrency(monthlyIncome) }}</p>
          <p v-if="incomeChange !== null" class="mt-1 text-[13px] text-muted-foreground">
            <span class="delta" :class="incomeChange >= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(incomeChange) }}</span>
            <span class="ml-1">vs mois dernier</span>
          </p>
        </section>

        <section class="card p-5">
          <p class="stat-label">Dépenses ce mois</p>
          <p class="stat-value mt-1 text-negative">{{ formatCurrency(monthlyExpense) }}</p>
          <p v-if="expenseChange !== null" class="mt-1 text-[13px] text-muted-foreground">
            <span class="delta" :class="expenseChange <= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(expenseChange) }}</span>
            <span class="ml-1">vs mois dernier</span>
          </p>
        </section>
      </div>
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card overflow-hidden">
        <div class="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 class="section-title">Dernières transactions</h2>
          <NuxtLink to="/transactions" class="text-[13px] font-medium text-primary-600 hover:underline">Tout voir</NuxtLink>
        </div>
        <ul v-if="recentTransactions.length" class="divide-y divide-border">
          <li v-for="transaction in recentTransactions" :key="transaction.id" class="flex items-center justify-between gap-3 px-5" :style="{ paddingTop: 'var(--row-py)', paddingBottom: 'var(--row-py)' }">
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-foreground">{{ transaction.description }}</p>
              <p class="truncate text-xs text-muted-foreground">
                {{ transaction.categoryName || 'Sans catégorie' }} · {{ formatDate(transaction.date) }}
              </p>
            </div>
            <span class="shrink-0 text-sm font-medium tabular-nums" :class="transaction.typeTransaction === 'revenu' ? 'text-positive' : 'text-negative'">
              {{ transaction.typeTransaction === 'revenu' ? '+' : '-' }} {{ formatCurrency(transaction.amount) }}
            </span>
          </li>
        </ul>
        <EmptyState v-else :icon="ReceiptText" title="Aucune transaction" description="Vos mouvements récents apparaîtront ici." />
      </section>

      <section class="card overflow-hidden">
        <div class="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 class="section-title">Budgets en cours</h2>
          <NuxtLink to="/budget" class="text-[13px] font-medium text-primary-600 hover:underline">Tout voir</NuxtLink>
        </div>
        <ul v-if="budgetSnapshot.length" class="divide-y divide-border">
          <li v-for="budget in budgetSnapshot" :key="budget.id" class="px-5" :style="{ paddingTop: 'var(--row-py)', paddingBottom: 'var(--row-py)' }">
            <div class="flex items-center justify-between gap-3">
              <p class="truncate text-sm font-medium text-foreground">{{ budget.name }}</p>
              <p class="shrink-0 text-sm tabular-nums" :class="budget.over ? 'text-negative' : 'text-muted-foreground'">
                {{ formatCurrency(budget.spent) }} / {{ formatCurrency(budget.amount) }}
              </p>
            </div>
            <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                  class="h-full rounded-full transition-[width] duration-300"
                  :class="budget.over ? 'bg-negative' : 'bg-primary'"
                  :style="{ width: `${Math.min(budget.progress, 100)}%` }"
              />
            </div>
          </li>
        </ul>
        <EmptyState v-else :icon="PieChart" title="Aucun budget" description="Créez une enveloppe pour suivre vos dépenses." />
      </section>
    </div>

    <section class="mt-6">
      <h2 class="section-title mb-3">Analyse</h2>
      <reportsStats :account-id="accountId === 'all' ? '' : accountId" />
    </section>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { PieChart, ReceiptText } from 'lucide-vue-next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { computeBudgetSpent } from '~/lib/budgetSpent'

useHead({ title: 'AirGap | Vue d\'ensemble' })
definePageMeta({ middleware: ['authenticated'] })

const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()
const dataVersion = useState('data-version', () => 0)

const accountId = ref(typeof route.query.account === 'string' && route.query.account ? route.query.account : 'all')

const { data: dashboard, pending: loading, error, refresh: refreshDashboard } = useAsyncData(
    'dashboard',
    () => requestFetch('/api/dashboard', {
      query: accountId.value !== 'all' ? { accountId: accountId.value } : {}
    }),
    { lazy: true, server: true, watch: [accountId] }
)

const { data: budgetsData, refresh: refreshBudgets } = await useFetch('/api/budgets', { key: 'overview-budgets' })
const { data: transactionsData, refresh: refreshTransactions } = await useFetch('/api/transactions', { key: 'overview-transactions' })

watch(dataVersion, async () => {
  await Promise.all([refreshDashboard(), refreshBudgets(), refreshTransactions()])
})

const activeAccounts = computed(() => (dashboard.value?.accounts ?? []).filter((account) => !account.isArchived))
const accounts = computed(() => dashboard.value?.accounts ?? [])

watch(error, (value) => {
  if (value && accountId.value !== 'all') accountId.value = 'all'
})

watch(accountId, async (value) => {
  const query = { ...route.query }
  if (value === 'all') delete query.account
  else query.account = value
  await router.replace({ query })
})

watch(() => route.query.account, (value) => {
  const next = typeof value === 'string' && value ? value : 'all'
  if (next !== accountId.value) accountId.value = next
})

const balance = computed(() => dashboard.value?.netWorth ?? 0)
const monthlyIncome = computed(() => dashboard.value?.currentMonth.income ?? 0)
const monthlyExpense = computed(() => dashboard.value?.currentMonth.expense ?? 0)
const prevIncome = computed(() => dashboard.value?.previousMonth.income ?? 0)
const prevExpense = computed(() => dashboard.value?.previousMonth.expense ?? 0)
const recentTransactions = computed(() => (dashboard.value?.recentTransactions ?? []).slice(0, 5))

const netWorthLabel = computed(() => accountId.value === 'all' ? 'Patrimoine total' : 'Solde du compte')

const incomeChange = computed(() => prevIncome.value === 0 ? null : ((monthlyIncome.value - prevIncome.value) / Math.abs(prevIncome.value)) * 100)
const expenseChange = computed(() => prevExpense.value === 0 ? null : ((monthlyExpense.value - prevExpense.value) / Math.abs(prevExpense.value)) * 100)
const balanceChange = computed(() => {
  const current = monthlyIncome.value - monthlyExpense.value
  const previous = prevIncome.value - prevExpense.value
  return previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100
})

const budgetSnapshot = computed(() => {
  const transactions = transactionsData.value?.transactions ?? []
  return (budgetsData.value?.budgets ?? []).slice(0, 3).map((budget) => {
    const spent = computeBudgetSpent(budget, transactions)
    const amount = Number(budget.amount) || 0
    return {
      ...budget,
      spent,
      over: spent > amount,
      progress: amount > 0 ? (spent / amount) * 100 : 0,
    }
  })
})

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0)
const formatPercent = (value) => {
  if (value === null) return '-'
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value)
  return `${value > 0 ? '+' : ''}${formatted}%`
}
const formatDate = (value) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(value))
</script>
