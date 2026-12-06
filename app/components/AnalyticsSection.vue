<template>
  <section>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-base font-semibold tracking-tight text-foreground">Analyse</h2>
      <p class="text-[13px] text-muted-foreground">{{ periodLabelLong }}</p>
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
          <CategoryBreakdown :data="categorySeries" :total="categoryTotal" :month-label="periodLabelLong" />
        </div>
        <div class="card p-5">
          <BalanceTrend :data="balanceSeries" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, watch } from 'vue'
import CashflowSankey from '~/components/charts/CashflowSankey.vue'
import CategoryBreakdown from '~/components/charts/CategoryBreakdown.vue'
import BalanceTrend from '~/components/charts/BalanceTrend.vue'
import { buildPeriodBalanceSeries } from '~/lib/dashboardSeries'

const props = defineProps({
  accountId: { type: String, default: '' },
  period: { type: String, default: 'month' },
})

const requestFetch = useRequestFetch()
const dataVersion = useState('data-version', () => 0)

const now = new Date()
const year = now.getFullYear()
const month = now.getMonth() + 1
const quarter = Math.floor(now.getMonth() / 3) + 1

const { data, pending, refresh } = await useAsyncData(
    'analytics',
    () => {
      const query = {
        year,
        ...(props.accountId ? { accountId: props.accountId } : {}),
      }
      if (props.period === 'month') query.month = month
      else if (props.period === 'quarter') query.quarter = quarter

      return requestFetch('/api/calendar/', { query })
    },
    { watch: [() => props.accountId, () => props.period] },
)

watch(dataVersion, () => refresh())

const periodLabelLong = computed(() => {
  if (props.period === 'month') {
    const label = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(now)
    return label.charAt(0).toUpperCase() + label.slice(1)
  }
  if (props.period === 'quarter') return `T${quarter} ${year}`
  return String(year)
})

const sankeyData = computed(() => {
  const income = new Map()
  const expense = new Map()

  for (const transaction of data.value?.transactions ?? []) {
    if (transaction.typeStr === 'transfer-in' || transaction.typeStr === 'transfer-out') continue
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

const balanceSeries = computed(() => buildPeriodBalanceSeries(
    data.value?.transactions ?? [],
    Number(data.value?.initialBalance || 0),
    props.period,
    year,
    month,
    quarter,
))

const categorySeries = computed(() => {
  const totals = new Map()

  for (const transaction of data.value?.transactions ?? []) {
    if (transaction.typeStr === 'income') continue
    if (transaction.typeStr === 'transfer-in' || transaction.typeStr === 'transfer-out') continue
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
</script>
