<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-foreground">Cashflow</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">Revenus, dépenses et net par mois.</p>
      </div>
      <div class="flex items-center gap-3 text-[11px] text-muted-foreground">
        <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full" :style="{ backgroundColor: 'var(--positive)' }" />Revenus</span>
        <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full" :style="{ backgroundColor: 'var(--negative)' }" />Dépenses</span>
        <span class="flex items-center gap-1.5"><span class="h-1.5 w-3 rounded-full bg-foreground/50" />Net</span>
      </div>
    </div>

    <div class="mt-3 flex h-5 items-center gap-2 text-xs text-muted-foreground">
      <template v-if="hovered !== null">
        <span class="font-medium text-foreground">{{ data[hovered]?.label }}</span>
        <span :style="{ color: 'var(--positive)' }">+ {{ formatCurrency(data[hovered]?.income) }}</span>
        <span :style="{ color: 'var(--negative)' }">- {{ formatCurrency(data[hovered]?.expense) }}</span>
        <span class="text-foreground">Net {{ formatSigned(data[hovered]?.net) }}</span>
      </template>
      <template v-else>
        <span>Net sur la période</span>
        <span class="font-medium tabular-nums" :class="totalNet >= 0 ? 'text-positive' : 'text-negative'">{{ formatSigned(totalNet) }}</span>
      </template>
    </div>

    <div
        class="relative mt-2 h-52"
        role="img"
        :aria-label="`Cashflow : ${totalNet >= 0 ? 'net positif' : 'net négatif'} de ${formatCurrency(Math.abs(totalNet))} sur la période.`"
        @mouseleave="hovered = null"
    >
      <div class="absolute inset-x-0 top-1/4 border-t border-border/50" />
      <div class="absolute inset-x-0 top-1/2 border-t border-border" />
      <div class="absolute inset-x-0 top-3/4 border-t border-border/50" />

      <div class="flex h-full items-stretch gap-1.5">
        <div
            v-for="(point, index) in data"
            :key="point.label"
            class="relative flex-1"
            @mouseenter="hovered = index"
        >
          <div
              class="absolute inset-x-0 bottom-1/2 rounded-t-[3px] transition-opacity"
              :class="hovered === null || hovered === index ? 'opacity-100' : 'opacity-40'"
              :style="{ height: `${barHeight(point.income)}%`, backgroundColor: 'var(--positive)' }"
              :title="`${point.label} · revenus ${formatCurrency(point.income)}`"
          />
          <div
              class="absolute inset-x-0 top-1/2 rounded-b-[3px] transition-opacity"
              :class="hovered === null || hovered === index ? 'opacity-100' : 'opacity-40'"
              :style="{ height: `${barHeight(point.expense)}%`, backgroundColor: 'var(--negative)' }"
              :title="`${point.label} · dépenses ${formatCurrency(point.expense)}`"
          />
        </div>
      </div>

      <svg
          class="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
      >
        <polyline
            :points="netPoints"
            fill="none"
            stroke="var(--color-foreground)"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
            opacity="0.5"
        />
      </svg>
    </div>

    <div class="mt-2 flex gap-1.5">
      <span
          v-for="point in data"
          :key="point.label"
          class="flex-1 text-center text-[11px] text-muted-foreground"
      >
        {{ point.label }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  data: { type: Array, default: () => [] },
})

const hovered = ref(null)

const maxValue = computed(() => {
  const values = props.data.flatMap((point) => [Number(point.income) || 0, Number(point.expense) || 0, Math.abs(Number(point.net) || 0)])
  return Math.max(...values, 1)
})

const totalNet = computed(() => props.data.reduce((sum, point) => sum + (Number(point.net) || 0), 0))

const netPoints = computed(() => {
  const count = props.data.length
  if (!count) return ''
  return props.data.map((point, index) => {
    const x = ((index + 0.5) / count) * 100
    const y = Math.min(Math.max(50 - ((Number(point.net) || 0) / maxValue.value) * 40, 5), 95)
    return `${x},${y}`
  }).join(' ')
})

function barHeight(value) {
  const amount = Number(value) || 0
  if (amount <= 0) return 0
  return Math.max((amount / maxValue.value) * 45, 1.5)
}

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
}).format(Number(value) || 0)

const formatSigned = (value) => {
  const amount = Number(value) || 0
  return `${amount >= 0 ? '+' : '-'} ${formatCurrency(Math.abs(amount))}`
}
</script>
