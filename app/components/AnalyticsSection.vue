<template>
  <section>
    <div class="mb-4 flex items-center justify-between gap-3">
      <h2 class="text-base font-semibold tracking-tight text-foreground">Analyse</h2>
      <div class="flex gap-1 rounded-lg border border-border bg-muted p-1">
        <button
            v-for="option in ranges"
            :key="option.value"
            type="button"
            class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
            :class="range === option.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
            @click="range = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div v-if="pending" class="space-y-4">
      <div class="card h-96 animate-pulse" />
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="card h-72 animate-pulse" />
        <div class="card h-72 animate-pulse" />
      </div>
    </div>

    <template v-else>
      <div class="card p-6">
        <CashflowSankey :sources="sankeyData.sources" :expenses="sankeyData.expenses" />
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <div class="card p-5">
          <CategoryBreakdown :data="categorySeries" :total="categoryTotal" :month-label="monthLabel" />
        </div>
        <div class="card p-5">
          <BalanceTrend :data="balanceSeries" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import CashflowSankey from '~/components/charts/CashflowSankey.vue'
import CategoryBreakdown from '~/components/charts/CategoryBreakdown.vue'
import BalanceTrend from '~/components/charts/BalanceTrend.vue'

const props = defineProps({
  accountId: { type: String, default: '' },
})

const requestFetch = useRequestFetch()
const dataVersion = useState('data-version', () => 0)
const range = ref('6m')
const currentYear = new Date().getFullYear()
const currentMonthIndex = new Date().getMonth()

const ranges = [
  { value: '6m', label: '6 mois' },
  { value: 'year', label: 'Année' },
]

const { data, pending, refresh } = await useAsyncData(
    'analytics',
    () => requestFetch('/api/calendar/', {
      query: {
        year: currentYear,
        ...(props.accountId ? { accountId: props.accountId } : {}),
      },
    }),
    { watch: [() => props.accountId] },
)

watch(dataVersion, () => refresh())

const monthFormatter = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

const monthly = computed(() => {
  const months = Array.from({ length: 12 }, (_, index) => ({
    key: `${currentYear}-${String(index + 1).padStart(2, '0')}`,
    label: monthFormatter.format(new Date(currentYear, index, 1)),
    income: 0,
    expense: 0,
  }))
  const byKey = new Map(months.map((month) => [month.key, month]))

  for (const transaction of data.value?.transactions ?? []) {
    const date = new Date(transaction.date)
    if (date.getFullYear() !== currentYear) continue
    const key = `${currentYear}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const month = byKey.get(key)
    if (!month) continue
    const amount = Math.abs(Number(transaction.amount) || 0)
    if (transaction.typeStr === 'income') month.income += amount
    else month.expense += amount
  }

  return months
})

const startIndex = computed(() => range.value === '6m' ? Math.max(0, currentMonthIndex - 5) : 0)

const rangeStartKey = computed(() => monthly.value[startIndex.value]?.key ?? `${currentYear}-01`)

const sankeyData = computed(() => {
  const income = new Map()
  const expense = new Map()

  for (const transaction of data.value?.transactions ?? []) {
    const date = new Date(transaction.date)
    if (date.getFullYear() !== currentYear) continue
    const key = `${currentYear}-${String(date.getMonth() + 1).padStart(2, '0')}`
    if (key < rangeStartKey.value) continue
    const name = transaction.category?.name || 'Autre'
    const amount = Math.abs(Number(transaction.amount) || 0)
    if (transaction.typeStr === 'income') income.set(name, (income.get(name) || 0) + amount)
    else expense.set(name, (expense.get(name) || 0) + amount)
  }

  return {
    sources: topWithOthers(income, 4),
    expenses: topWithOthers(expense, 3),
  }
})

function topWithOthers(totals, limit) {
  const sorted = [...totals.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((left, right) => right.amount - left.amount)
  const top = sorted.slice(0, limit)
  const rest = sorted.slice(limit).reduce((sum, item) => sum + item.amount, 0)
  if (rest > 0) top.push({ name: 'Autres', amount: rest })
  return top
}

const balanceSeries = computed(() => {
  let running = Number(data.value?.initialBalance || 0)
  const series = monthly.value.map((month) => {
    running += month.income - month.expense
    return { label: month.label, balance: running }
  })
  return series.slice(startIndex.value)
})

const categorySeries = computed(() => {
  const key = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}`
  const totals = new Map()

  for (const transaction of data.value?.transactions ?? []) {
    const date = new Date(transaction.date)
    const transactionKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    if (transactionKey !== key || transaction.typeStr === 'income') continue
    const name = transaction.category?.name || 'Autre'
    totals.set(name, (totals.get(name) || 0) + Math.abs(Number(transaction.amount) || 0))
  }

  const sorted = [...totals.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((left, right) => right.amount - left.amount)

  const top = sorted.slice(0, 5)
  const rest = sorted.slice(5).reduce((sum, item) => sum + item.amount, 0)
  if (rest > 0) top.push({ name: 'Autres', amount: rest })

  const total = top.reduce((sum, item) => sum + item.amount, 0)
  return top.map((item) => ({
    ...item,
    share: total > 0 ? (item.amount / total) * 100 : 0,
  }))
})

const categoryTotal = computed(() => categorySeries.value.reduce((sum, item) => sum + item.amount, 0))
const monthLabel = computed(() => {
  const label = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date())
  return label.charAt(0).toUpperCase() + label.slice(1)
})
</script>
