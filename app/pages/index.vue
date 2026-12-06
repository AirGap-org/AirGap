<template>
  <div>
    <PageHeader
        title="Vue d'ensemble"
        description="Votre situation financière, sans bruit."
    >
      <template #actions>
        <SegmentedControl v-model="period" :options="periodOptions" aria-label="Période d’analyse" />
      </template>
    </PageHeader>

    <div class="grid gap-4 lg:grid-cols-3">
      <section class="card p-6 lg:col-span-2">
        <p class="stat-label">{{ netWorthLabel }}</p>
        <div v-if="loading" class="mt-2 h-10 w-48 animate-pulse rounded-md bg-muted" />
        <Amount v-else :value="balance" class="mt-1 block text-4xl font-semibold tracking-tight text-foreground" />

        <div v-if="!loading && balanceChange !== null" class="mt-2 flex items-center gap-2 text-[13px] text-muted-foreground">
          <span class="delta" :class="balanceChange >= 0 ? 'text-positive' : 'text-negative'">
            {{ formatPercent(balanceChange) }}
          </span>
          <span>{{ previousPeriodLabel }}</span>
        </div>

        <div class="mt-6 divide-y divide-border border-t border-border">
          <button
              v-for="account in accounts"
              :key="account.id"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-foreground"
              :class="accountId === account.id ? 'text-foreground' : 'text-muted-foreground'"
              :title="accountDetail(account)"
              @click="accountId = account.id"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="accountId === account.id ? 'bg-primary' : 'bg-border'" />
              <span class="flex min-w-0 flex-col">
                <span class="truncate text-sm">{{ account.name }}</span>
                <span v-if="account.openingBalance !== 0" class="truncate text-xs text-muted-foreground">
                  dont solde initial <Amount :value="account.openingBalance" />
                </span>
              </span>
            </span>
            <Amount :value="account.currentBalance" class="shrink-0 text-sm font-medium" />
          </button>
        </div>
      </section>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <section class="card p-5">
          <p class="stat-label">Revenus {{ periodLabel }}</p>
          <Amount :value="periodIncome" class="stat-value mt-1 block" />
          <p v-if="incomeChange !== null" class="mt-1 text-[13px] text-muted-foreground">
            <span class="delta" :class="incomeChange >= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(incomeChange) }}</span>
            <span class="ml-1">{{ previousPeriodLabel }}</span>
          </p>
        </section>

        <section class="card p-5">
          <p class="stat-label">Dépenses {{ periodLabel }}</p>
          <Amount :value="periodExpense" tone="negative" class="stat-value mt-1 block" />
          <p v-if="expenseChange !== null" class="mt-1 text-[13px] text-muted-foreground">
            <span class="delta" :class="expenseChange <= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(expenseChange) }}</span>
            <span class="ml-1">{{ previousPeriodLabel }}</span>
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
                {{ transaction.categoryName || (transaction.typeTransaction === 'transfert' ? 'Virement' : 'Sans catégorie') }} · {{ formatDate(transaction.date) }}
              </p>
            </div>
            <Amount
                :value="recentAmount(transaction)"
                signed
                tone="auto"
                class="shrink-0 text-sm font-medium"
            />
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
              <p class="shrink-0 text-sm">
                <Amount :value="budget.spent" :class="budget.over ? 'text-negative' : 'text-muted-foreground'" />
                /
                <Amount :value="budget.amount" :class="budget.over ? 'text-negative' : 'text-muted-foreground'" />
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

    <ClientOnly>
      <AnalyticsSection class="mt-8" :account-id="accountId === 'all' ? '' : accountId" :period="period" />
      <template #fallback>
        <div class="mt-8 space-y-4">
          <div class="card h-96 animate-pulse" />
          <div class="grid gap-4 lg:grid-cols-2">
            <div class="card h-72 animate-pulse" />
            <div class="card h-72 animate-pulse" />
          </div>
        </div>
      </template>
    </ClientOnly>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { PieChart, ReceiptText } from 'lucide-vue-next'
import Amount from '~/components/Amount.vue'
import SegmentedControl from '~/components/SegmentedControl.vue'
import { computeBudgetSpent } from '~/lib/budgetSpent'
import { formatCurrency, formatPercent, formatSignedCurrency } from '~/lib/format'

useHead({ title: 'AirGap | Vue d\'ensemble' })
definePageMeta({ middleware: ['authenticated'] })

const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()
const dataVersion = useState('data-version', () => 0)

const accountId = ref(typeof route.query.account === 'string' && route.query.account ? route.query.account : 'all')
const period = ref(parsePeriod(route.query.period))

const periodOptions = [
    { value: 'month', label: 'Mois' },
    { value: 'quarter', label: 'Trimestre' },
    { value: 'year', label: 'Année' },
]

const periodLabels = {
    month: 'ce mois',
    quarter: 'ce trimestre',
    year: 'cette année',
}

const previousPeriodLabels = {
    month: 'vs mois précédent',
    quarter: 'vs trimestre précédent',
    year: 'vs année précédente',
}

function parsePeriod(value) {
    return value === 'quarter' || value === 'year' ? value : 'month'
}

const periodLabel = computed(() => periodLabels[period.value])
const previousPeriodLabel = computed(() => previousPeriodLabels[period.value])

const { data: dashboard, pending: loading, error, refresh: refreshDashboard } = useAsyncData(
    'dashboard',
    () => requestFetch('/api/dashboard', {
      query: {
        ...(accountId.value !== 'all' ? { accountId: accountId.value } : {}),
        period: period.value,
      }
    }),
    { lazy: true, server: true, watch: [accountId, period] }
)

const { data: budgetsData, refresh: refreshBudgets } = await useFetch('/api/budgets', { key: 'overview-budgets' })
const { data: transactionsData, refresh: refreshTransactions } = await useFetch('/api/transactions', { key: 'overview-transactions' })

watch(dataVersion, async () => {
  await Promise.all([refreshDashboard(), refreshBudgets(), refreshTransactions()])
})

const accounts = computed(() => dashboard.value?.accounts ?? [])

const accountDetail = (account) => {
  if (!account?.openingBalance) return undefined
  return `Solde initial ${formatCurrency(account.openingBalance)} · Mouvements ${formatSignedCurrency(account.movements ?? 0)}`
}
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

watch(period, async (value) => {
  const query = { ...route.query }
  if (value === 'month') delete query.period
  else query.period = value
  await router.replace({ query })
})

watch(() => route.query.period, (value) => {
  const next = parsePeriod(value)
  if (next !== period.value) period.value = next
})

const balance = computed(() => dashboard.value?.netWorth ?? 0)
const periodIncome = computed(() => dashboard.value?.currentPeriod.income ?? 0)
const periodExpense = computed(() => dashboard.value?.currentPeriod.expense ?? 0)
const prevIncome = computed(() => dashboard.value?.previousPeriod.income ?? 0)
const prevExpense = computed(() => dashboard.value?.previousPeriod.expense ?? 0)
const recentTransactions = computed(() => (dashboard.value?.recentTransactions ?? []).slice(0, 5))

const recentAmount = (transaction) => {
  const amount = Number(transaction.amount) || 0
  if (transaction.typeTransaction === 'transfert') {
    return transaction.transferDirection === 'in' ? amount : -amount
  }
  return transaction.typeTransaction === 'revenu' ? amount : -amount
}

const netWorthLabel = computed(() => accountId.value === 'all' ? 'Patrimoine total' : 'Solde du compte')

const incomeChange = computed(() => prevIncome.value === 0 ? null : ((periodIncome.value - prevIncome.value) / Math.abs(prevIncome.value)) * 100)
const expenseChange = computed(() => prevExpense.value === 0 ? null : ((periodExpense.value - prevExpense.value) / Math.abs(prevExpense.value)) * 100)
const balanceChange = computed(() => {
  const current = periodIncome.value - periodExpense.value
  const previous = prevIncome.value - prevExpense.value
  return previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100
})

const budgetSnapshot = computed(() => {
  const transactions = (transactionsData.value?.transactions ?? [])
      .filter((transaction) => accountId.value === 'all' || transaction.accountId === accountId.value)
  return (budgetsData.value?.budgets ?? [])
      .filter((budget) => accountId.value === 'all' || budget.accountId === accountId.value)
      .slice(0, 3)
      .map((budget) => {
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

const formatDate = (value) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(value))
</script>
