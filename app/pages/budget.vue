<template>
  <div>
    <PageHeader title="Budgets" description="Des enveloppes claires, un rythme maîtrisé.">
      <template #actions>
        <button type="button" class="btn btn-primary h-9" @click="openCreate">
          <Plus class="h-4 w-4" />
          Nouveau budget
        </button>
      </template>
    </PageHeader>

    <section class="card mb-4 grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <div class="p-5">
        <p class="stat-label">Total alloué</p>
        <p class="stat-value mt-1">{{ formatCurrency(totals.amount) }}</p>
      </div>
      <div class="p-5">
        <p class="stat-label">Dépensé</p>
        <p class="stat-value mt-1">{{ formatCurrency(totals.spent) }}</p>
      </div>
      <div class="p-5">
        <p class="stat-label">Reste</p>
        <p class="stat-value mt-1" :class="totals.remaining < 0 ? 'text-negative' : 'text-positive'">
          {{ formatCurrency(totals.remaining) }}
        </p>
      </div>
    </section>

    <div class="mb-4 flex items-center justify-between gap-3">
      <div class="flex gap-1 rounded-lg border border-border bg-muted p-1">
        <button
            v-for="filter in periodFilters"
            :key="filter.value"
            type="button"
            class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
            :class="periodFilter === filter.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
            @click="periodFilter = filter.value"
        >
          {{ filter.label }}
        </button>
      </div>
      <p class="text-sm text-muted-foreground">{{ visibleBudgets.length }} budget{{ visibleBudgets.length > 1 ? 's' : '' }}</p>
    </div>

    <div v-if="loading" class="grid gap-3 lg:grid-cols-2">
      <div v-for="i in 4" :key="i" class="card h-40 animate-pulse" />
    </div>

    <EmptyState
        v-else-if="!visibleBudgets.length"
        :icon="PieChart"
        title="Aucun budget"
        description="Créez une enveloppe pour suivre une catégorie de dépenses."
    >
      <button type="button" class="btn btn-primary mt-1" @click="openCreate">
        <Plus class="h-4 w-4" />
        Créer un budget
      </button>
    </EmptyState>

    <div v-else class="grid gap-3 lg:grid-cols-2">
      <BudgetCard
          v-for="budget in visibleBudgets"
          :key="budget.id"
          :budget="budget"
          :spent="spentFor(budget)"
          @edit="openEdit"
          @delete="remove"
      />
    </div>

    <BudgetModal
        v-model="showModal"
        :budget="editingBudget"
        @budget-added="onSaved"
        @budget-updated="onSaved"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { PieChart, Plus } from 'lucide-vue-next'
import BudgetCard from '~/components/budgets/BudgetCard.vue'
import { computeBudgetSpent } from '~/lib/budgetSpent'
import { useToast } from '~/composables/useToast'
import { useConfirm } from '~/composables/useConfirm'

useHead({ title: 'AirGap | Budgets' })
definePageMeta({ middleware: ['authenticated'] })

const dataVersion = useState('data-version', () => 0)
const { show } = useToast()
const { confirm } = useConfirm()
const loading = ref(true)
const budgets = ref([])
const transactions = ref([])
const showModal = ref(false)
const editingBudget = ref(null)
const periodFilter = ref('all')
const route = useRoute()

const accountFilter = computed(() => typeof route.query.account === 'string' && route.query.account ? route.query.account : 'all')

const periodFilters = [
  { value: 'all', label: 'Tous' },
  { value: 'monthly', label: 'Mensuels' },
  { value: 'yearly', label: 'Annuels' },
]

const visibleBudgets = computed(() => {
  const scoped = budgets.value.filter((budget) =>
      accountFilter.value === 'all' || budget.accountId === accountFilter.value
  )
  const sorted = [...scoped].sort((a, b) => new Date(b.startDate) - new Date(a.startDate))
  if (periodFilter.value === 'all') return sorted
  return sorted.filter((budget) => budgetPeriod(budget) === periodFilter.value)
})

const totals = computed(() => {
  const amount = visibleBudgets.value.reduce((sum, budget) => sum + Number(budget.amount || 0), 0)
  const spent = visibleBudgets.value.reduce((sum, budget) => sum + spentFor(budget), 0)
  return { amount, spent, remaining: amount - spent }
})

onMounted(loadData)
watch(dataVersion, loadData)

async function loadData() {
  loading.value = true
  try {
    const [budgetsResult, transactionsResult] = await Promise.allSettled([
      $fetch('/api/budgets'),
      $fetch('/api/transactions'),
    ])
    budgets.value = budgetsResult.status === 'fulfilled' ? (budgetsResult.value.budgets || []) : []
    transactions.value = transactionsResult.status === 'fulfilled' ? (transactionsResult.value.transactions || []) : []
  } finally {
    loading.value = false
  }
}

function spentFor(budget) {
  return computeBudgetSpent(budget, transactions.value)
}

function budgetPeriod(budget) {
  const start = new Date(budget.startDate)
  const end = new Date(budget.endDate)
  const days = Math.ceil(Math.abs(end - start) / (1000 * 60 * 60 * 24))
  return days > 32 ? 'yearly' : 'monthly'
}

function openCreate() {
  editingBudget.value = null
  showModal.value = true
}

function openEdit(budget) {
  editingBudget.value = budget
  showModal.value = true
}

async function onSaved() {
  showModal.value = false
  await loadData()
  notify('Budget enregistré.', 'positive')
}

async function remove(budget) {
  const accepted = await confirm({
    title: 'Supprimer le budget',
    description: `« ${budget.name} » sera définitivement supprimé.`,
    confirmLabel: 'Supprimer',
    tone: 'danger',
  })
  if (!accepted) return

  try {
    await $fetch(`/api/budgets/${budget.id}`, { method: 'DELETE' })
    budgets.value = budgets.value.filter((item) => item.id !== budget.id)
    notify('Budget supprimé.', 'positive')
  } catch {
    notify('Impossible de supprimer ce budget.', 'negative')
  }
}

function notify(message, tone = 'default') {
  show(message, { tone })
}

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR'
}).format(Number(value) || 0)
</script>
