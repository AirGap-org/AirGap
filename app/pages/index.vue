<template>
  <div class="py-6 sm:py-8">
    <div class="w-full">
      <div class="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 class="page-title">Tableau de bord</h1>
          <p class="page-subtitle mt-1">Vue d'ensemble de vos finances.</p>
        </div>

        <div class="w-full sm:w-56">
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

      <div class="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div class="card p-5">
          <p class="stat-label">{{ netWorthLabel }}</p>
          <div v-if="loading" class="mt-3 h-8 w-28 animate-pulse rounded-md bg-muted" />
          <p v-else class="stat-value mt-1">{{ formatCurrency(balance) }}</p>

          <p v-if="!loading && balanceChange !== null" class="mt-2 text-sm text-muted-foreground">
            <span :class="balanceChange >= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(balanceChange) }}</span>
            vs mois dernier
          </p>
        </div>

        <div class="card p-5">
          <p class="stat-label">Revenus (ce mois)</p>
          <div v-if="loading" class="mt-3 h-8 w-28 animate-pulse rounded-md bg-muted" />
          <p v-else class="stat-value mt-1">{{ formatCurrency(monthlyIncome) }}</p>

          <p v-if="!loading && incomeChange !== null" class="mt-2 text-sm text-muted-foreground">
            <span :class="incomeChange >= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(incomeChange) }}</span>
            vs mois dernier
          </p>
        </div>

        <div class="card p-5">
          <p class="stat-label">Dépenses (ce mois)</p>
          <div v-if="loading" class="mt-3 h-8 w-28 animate-pulse rounded-md bg-muted" />
          <p v-else class="stat-value mt-1 text-negative">{{ formatCurrency(monthlyExpense) }}</p>

          <p v-if="!loading && expenseChange !== null" class="mt-2 text-sm text-muted-foreground">
            <span :class="expenseChange <= 0 ? 'text-positive' : 'text-negative'">{{ formatPercent(expenseChange) }}</span>
            vs mois dernier
          </p>
        </div>
      </div>

      <div v-if="!loading && accounts.length > 0" class="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
            v-for="account in accounts"
            :key="account.id"
            type="button"
            class="card cursor-pointer p-4 text-left transition-all duration-200"
            :class="accountId === account.id
              ? 'border-primary-500 ring-2 ring-primary-500/30'
              : 'hover:border-primary-400'"
            :aria-pressed="accountId === account.id"
            @click="accountId = account.id"
        >
          <p class="truncate text-sm text-muted-foreground">{{ account.name }}</p>
          <p class="mt-1 text-lg font-semibold tabular-nums text-foreground">{{ formatCurrency(account.currentBalance) }}</p>
        </button>
      </div>

      <div v-if="loading" class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div class="card h-72 animate-pulse" />
        <div class="card h-72 animate-pulse" />
      </div>

      <reportsStats v-else :account-id="accountId === 'all' ? '' : accountId" />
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

// Un compte inconnu ou non autorisé dans l'URL retombe sur « Tous les comptes ».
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

const incomeChange = computed(() => prevIncome.value === 0 ? null : ((monthlyIncome.value - prevIncome.value) / Math.abs(prevIncome.value)) * 100);
const expenseChange = computed(() => prevExpense.value === 0 ? null : ((monthlyExpense.value - prevExpense.value) / Math.abs(prevExpense.value)) * 100);
const balanceChange = computed(() => {
  const curBal = monthlyIncome.value - monthlyExpense.value;
  const prevBal = prevIncome.value - prevExpense.value;
  return prevBal === 0 ? null : ((curBal - prevBal) / Math.abs(prevBal)) * 100;
});

const formatCurrency = (val) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(val);
const formatPercent = (val) => {
  if (val === null) return '-';
  const value = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(val);
  return `${val > 0 ? '+' : ''}${value}%`;
};
</script>
