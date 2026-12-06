<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-foreground">Versements et retraits</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">Virements entrants et sortants du compte, par mois.</p>
      </div>
      <p class="flex items-center gap-3 text-xs text-muted-foreground">
        <span class="flex items-center gap-1.5">
          <span class="h-2 w-2 rounded-sm" :style="{ background: 'var(--positive)' }" />
          Versements {{ formatCurrency(totals.deposits) }}
        </span>
        <span class="flex items-center gap-1.5">
          <span class="h-2 w-2 rounded-sm" :style="{ background: 'var(--negative)' }" />
          Retraits {{ formatCurrency(totals.withdrawals) }}
        </span>
      </p>
    </div>

    <svg
        :viewBox="`0 0 ${width} ${height}`"
        class="mt-2 h-auto w-full"
        role="img"
        :aria-label="`Versements ${formatCurrency(totals.deposits)} et retraits ${formatCurrency(totals.withdrawals)} sur l’année.`"
    >
      <line
          :x1="plotLeft"
          :x2="width - plotRight"
          :y1="zeroY"
          :y2="zeroY"
          stroke="var(--color-border)"
          stroke-width="1"
      />

      <g v-for="bar in bars" :key="`${bar.month}-${bar.kind}`">
        <rect
            :x="bar.x"
            :y="bar.y"
            :width="barWidth"
            :height="bar.height"
            :rx="2"
            :fill="bar.kind === 'in' ? 'var(--positive)' : 'var(--negative)'"
            :opacity="bar.value > 0 ? 0.85 : 0"
        >
          <title>{{ bar.label }} · {{ bar.kind === 'in' ? 'Versements' : 'Retraits' }} {{ formatCurrency(bar.value) }}</title>
        </rect>
      </g>

      <text
          v-for="(point, index) in data"
          :key="`label-${point.month}`"
          :x="slotCenter(index)"
          :y="height - 8"
          text-anchor="middle"
          font-size="10"
          fill="var(--color-muted-foreground)"
          :class="index % 2 === 0 || index === data.length - 1 ? '' : 'hidden sm:block'"
      >
        {{ point.label }}
      </text>
    </svg>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { formatCurrency } from '~/lib/format'

const props = defineProps({
  data: { type: Array, default: () => [] },
})

const width = 640
const height = 190
const plotTop = 14
const plotBottom = 158
const plotLeft = 56
const plotRight = 16

const totals = computed(() => props.data.reduce((acc, point) => ({
  deposits: acc.deposits + Number(point.deposits || 0),
  withdrawals: acc.withdrawals + Number(point.withdrawals || 0),
}), { deposits: 0, withdrawals: 0 }))

const maxDeposits = computed(() => Math.max(...props.data.map((point) => Number(point.deposits) || 0), 1))
const maxWithdrawals = computed(() => Math.max(...props.data.map((point) => Number(point.withdrawals) || 0), 1))

const zeroY = computed(() => plotTop + (plotBottom - plotTop) * (maxDeposits.value / (maxDeposits.value + maxWithdrawals.value)))
const usableUp = computed(() => zeroY.value - plotTop)
const usableDown = computed(() => plotBottom - zeroY.value)

const barWidth = computed(() => {
  const slot = (width - plotLeft - plotRight) / Math.max(props.data.length, 1)
  return Math.max(6, slot * 0.28)
})

function slotCenter(index) {
  const slot = (width - plotLeft - plotRight) / Math.max(props.data.length, 1)
  return plotLeft + slot * index + slot / 2
}

const bars = computed(() => props.data.flatMap((point, index) => {
  const center = slotCenter(index)
  const gap = 2

  const depositValue = Number(point.deposits) || 0
  const depositHeight = (depositValue / maxDeposits.value) * usableUp.value

  const withdrawalValue = Number(point.withdrawals) || 0
  const withdrawalHeight = (withdrawalValue / maxWithdrawals.value) * usableDown.value

  return [
    {
      month: point.month,
      label: point.label,
      kind: 'in',
      value: depositValue,
      x: center - barWidth.value - gap / 2,
      y: zeroY.value - depositHeight,
      height: depositHeight,
    },
    {
      month: point.month,
      label: point.label,
      kind: 'out',
      value: withdrawalValue,
      x: center + gap / 2,
      y: zeroY.value,
      height: withdrawalHeight,
    },
  ]
}))
</script>
