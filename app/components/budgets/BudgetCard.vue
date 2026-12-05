<template>
  <article class="card flex flex-col p-5">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-medium text-foreground">{{ budget.name }}</p>
        <p class="truncate text-xs text-muted-foreground">
          {{ categoryLabel }} · {{ budget.accountName || '—' }}
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <button
            type="button"
            class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Modifier le budget"
            @click="$emit('edit', budget)"
        >
          <SquarePen class="h-4 w-4" />
        </button>
        <button
            type="button"
            class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-negative"
            aria-label="Supprimer le budget"
            @click="$emit('delete', budget)"
        >
          <Trash2 class="h-4 w-4" />
        </button>
      </div>
    </div>

    <div class="mt-4 flex items-end justify-between gap-3">
      <p class="text-xl font-semibold tabular-nums text-foreground">
        {{ formatCurrency(spent) }}
        <span class="text-sm font-normal text-muted-foreground">/ {{ formatCurrency(budget.amount) }}</span>
      </p>
      <span class="badge shrink-0" :class="statusClass">{{ statusLabel }}</span>
    </div>

    <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
      <div class="h-full rounded-full transition-[width] duration-300" :class="barClass" :style="{ width: `${progress}%` }" />
    </div>

    <div class="mt-2 flex items-center justify-between text-xs text-muted-foreground">
      <span>{{ formatDateRange(budget.startDate, budget.endDate) }}</span>
      <span :class="over ? 'text-negative' : 'text-muted-foreground'">
        {{ over ? 'Dépassé de' : 'Reste' }} {{ formatCurrency(Math.abs(remaining)) }}
      </span>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { SquarePen, Trash2 } from 'lucide-vue-next'

const props = defineProps({
  budget: { type: Object, required: true },
  spent: { type: Number, default: 0 },
})

defineEmits(['edit', 'delete'])

const amount = computed(() => Number(props.budget.amount) || 0)
const over = computed(() => props.spent > amount.value)
const remaining = computed(() => amount.value - props.spent)
const progress = computed(() => amount.value > 0 ? Math.min((props.spent / amount.value) * 100, 100) : 0)

const categoryLabel = computed(() => {
  const names = (props.budget.categories || []).map((category) => category.name)
  return names.length ? names.join(', ') : 'Sans catégorie'
})

const paceRatio = computed(() => {
  const start = new Date(props.budget.startDate).getTime()
  const end = new Date(props.budget.endDate).getTime()
  if (!start || !end || end <= start) return 0
  return Math.min(Math.max((Date.now() - start) / (end - start), 0), 1)
})

const spentRatio = computed(() => amount.value > 0 ? props.spent / amount.value : 0)

const status = computed(() => {
  if (over.value) return 'over'
  if (spentRatio.value <= paceRatio.value) return 'on-track'
  return 'ahead'
})

const statusLabel = computed(() => ({
  over: 'Dépassé',
  'on-track': 'Dans les temps',
  ahead: 'En avance',
}[status.value]))

const statusClass = computed(() => ({
  over: 'border-negative/30 text-negative',
  'on-track': 'border-positive/30 text-positive',
  ahead: 'border-warning/30 text-warning',
}[status.value]))

const barClass = computed(() => ({
  over: 'bg-negative',
  'on-track': 'bg-primary',
  ahead: 'bg-warning',
}[status.value]))

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR'
}).format(Number(value) || 0)

const formatDateRange = (startDate, endDate) => {
  const formatter = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' })
  return `${formatter.format(new Date(startDate))} – ${formatter.format(new Date(endDate))}`
}
</script>
