<template>
  <div>
    <div class="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <h1 class="page-title">Tableau de bord</h1>
        <p class="page-subtitle mt-1">Votre situation financière en un coup d'œil.</p>
      </div>

      <div class="w-full sm:w-52">
        <Select :model-value="accountId" @update:model-value="accountId = $event">
          <SelectTrigger class="w-full" aria-label="Filtrer le tableau de bord par compte">
            <SelectValue placeholder="Tous les comptes" />
          </SelectTrigger>
          <SelectContent class="bg-popover">
            <SelectItem value="all" class="cursor-pointer">
              Tous les comptes
            </SelectItem>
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
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-[1.5fr_1fr_1fr]">
      <div class="card p-5">
        <p class="stat-label">{{ netWorthLabel }}</p>
        <div v-if="loading" class="mt-2 h-8 w-28 animate-pulse rounded bg-muted" />
        <p v-else class="stat-value mt-1">{{ formatCurrency(balance) }}</p>
        <p v-if="!loading && balanceChange !== null" class="mt-1 text-[13px] text-muted-foreground">
          <span class="delta" :class="balanceChange >= 0 ? 'text-positive' : 'text-negative'">
            {{ formatPercent(balanceChange) }}
          </span>
          <span class="ml-1">vs mois dernier</span>
        </p>
      </div>

      <div class="card p-5">
        <p class="stat-label">Revenus ce mois</p>
        <div v-if="loading" class="mt-2 h-8 w-28 animate-pulse rounded bg-muted" />
        <p v-else class="stat-value mt-1">{{ formatCurrency(monthlyIncome) }}</p>
        <p v-if="!loading && incomeChange !== null" class="mt-1 text-[13px] text-muted-foreground">
          <span class="delta" :class="incomeChange >= 0 ? 'text-positive' : 'text-negative'">
            {{ formatPercent(incomeChange) }}
          </span>
          <span class="ml-1">vs mois dernier</span>
        </p>
      </div>

      <div class="card p-5">
        <p class="stat-label">Dépenses ce mois</p>
        <div v-if="loading" class="mt-2 h-8 w-28 animate-pulse rounded bg-muted" />
        <p v-else class="stat-value mt-1 text-negative">{{ formatCurrency(monthlyExpense) }}</p>
        <p v-if="!loading && expenseChange !== null" class="mt-1 text-[13px] text-muted-foreground">
          <span class="delta" :class="expenseChange <= 0 ? 'text-positive' : 'text-negative'">
            {{ formatPercent(expenseChange) }}
          </span>
          <span class="ml-1">vs mois dernier</span>
        </p>
      </div>
    </div>

    <div v-if="!loading && accounts.length > 0" class="mt-6">
      <h2 class="mb-3 text-sm font-medium text-muted-foreground">Comptes</h2>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <button
            v-for="account in accounts"
            :key="account.id"
            type="button"
            class="card cursor-pointer p-4 text-left transition-colors"
            :class="accountId === account.id
              ? 'border-primary-500 ring-1 ring-primary-500/40'
              : 'hover:border-primary-400'"
            :aria-pressed="accountId === account.id"
            @click="accountId = account.id"
        >
          <p class="truncate text-[13px] text-muted-foreground">{{ account.name }}</p>
          <p class="mt-1 text-base font-semibold tabular-nums text-foreground">{{ formatCurrency(account.currentBalance) }}</p>
        </button>
      </div>
    </div>

    <div v-if="!loading && recentTransactions.length" class="card mt-6 overflow-hidden">
      <div class="flex items-center justify-between border-b border-border px-5 py-3">
        <h2 class="text-sm font-medium text-foreground">Dernières transactions</h2>
        <NuxtLink to="/transactions" class="text-sm text-primary-600 hover:underline">
          Tout voir
        </NuxtLink>
      </div>
      <ul class="divide-y divide-border">
        <li
            v-for="transaction in recentTransactions"
            :key="transaction.id"
            class="flex items-center justify-between gap-3 px-5 py-3"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-foreground">{{ transaction.description }}</p>
            <p class="truncate text-xs text-muted-foreground">
              {{ transaction.categoryName || 'Sans catégorie' }} · {{ formatDate(transaction.date) }}
            </p>
          </div>
          <span
              class="shrink-0 text-sm font-medium tabular-nums"
              :class="transaction.typeTransaction === 'revenu' ? 'text-positive' : 'text-negative'"
          >
            {{ transaction.typeTransaction === 'revenu' ? '+' : '-' }} {{ formatCurrency(transaction.amount) }}
          </span>
        </li>
      </ul>
    </div>

    <div v-if="loading" class="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="card h-72 animate-pulse" />
      <div class="card h-72 animate-pulse" />
    </div>

    <div v-else class="mt-6">
      <reportsStats :account-id="accountId === 'all' ? '' : accountId" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select';

useHead({
  title: 'AirGap | Accueil',
})

definePageMeta({
  middleware: ['authenticated']
});

const route = useRoute();
const router = useRouter();

const accountId = ref(typeof route.query.account === 'string' && route.query.account ? route.query.account : 'all');

const requestFetch = useRequestFetch()

const { data: dashboard, pending: loading, error } = useAsyncData(
    'dashboard',
    () => requestFetch('/api/dashboard', {
      query: accountId.value !== 'all' ? { accountId: accountId.value } : {}
    }),
    {
      lazy: true,
      server: true,
      watch: [accountId],
    }
);

const activeAccounts = computed(() => (dashboard.value?.accounts ?? []).filter((account) => !account.isArchived));

watch(error, (value) => {
  if (value && accountId.value !== 'all') {
    accountId.value = 'all';
  }
});

watch(accountId, async (value) => {
  const query = { ...route.query };
  if (value === 'all') {
    delete query.account;
  } else {
    query.account = value;
  }
  await router.replace({ query });
});

watch(() => route.query.account, (value) => {
  const next = typeof value === 'string' && value ? value : 'all';
  if (next !== accountId.value) {
    accountId.value = next;
  }
});

const balance = computed(() => dashboard.value?.netWorth ?? 0)
const accounts = computed(() => dashboard.value?.accounts ?? [])
const monthlyIncome = computed(() => dashboard.value?.currentMonth.income ?? 0)
const monthlyExpense = computed(() => dashboard.value?.currentMonth.expense ?? 0)
const prevIncome = computed(() => dashboard.value?.previousMonth.income ?? 0)
const prevExpense = computed(() => dashboard.value?.previousMonth.expense ?? 0)

const netWorthLabel = computed(() => accountId.value === 'all' ? 'Patrimoine total' : 'Solde du compte')
const recentTransactions = computed(() => dashboard.value?.recentTransactions ?? [])

const incomeChange = computed(() => prevIncome.value === 0 ? null : ((monthlyIncome.value - prevIncome.value) / Math.abs(prevIncome.value)) * 100);
const expenseChange = computed(() => prevExpense.value === 0 ? null : ((monthlyExpense.value - prevExpense.value) / Math.abs(prevExpense.value)) * 100);
const balanceChange = computed(() => {
  const curBal = monthlyIncome.value - monthlyExpense.value;
  const prevBal = prevIncome.value - prevExpense.value;
  return prevBal === 0 ? null : ((curBal - prevBal) / Math.abs(prevBal)) * 100;
});

const formatCurrency = (val) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(val);
const formatDate = (value) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(value));
const formatPercent = (val) => {
  if (val === null) return '-';
  const value = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(val);
  return `${val > 0 ? '+' : ''}${value}%`;
};
</script>
