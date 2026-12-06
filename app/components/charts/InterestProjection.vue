<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-foreground">Intérêts estimés</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">
          Projection à solde constant : solde × taux ÷ 12 par mois, hors fiscalité.
        </p>
      </div>
      <p class="text-sm tabular-nums text-muted-foreground">
        <span class="font-semibold text-foreground">{{ formatCurrency(total) }}</span>
        <span class="ml-1">sur 12 mois</span>
      </p>
    </div>

    <svg
        :viewBox="`0 0 ${width} ${height}`"
        class="mt-2 h-auto w-full"
        role="img"
        :aria-label="`Intérêts estimés sur 12 mois : ${formatCurrency(total)} au taux de ${formatRate(rate)}.`"
    >
      <defs>
        <linearGradient id="interest-area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.18" />
          <stop offset="100%" stop-color="var(--primary)" stop-opacity="0" />
        </linearGradient>
      </defs>

      <g v-for="grid in gridLines" :key="grid.value">
        <line
            :x1="plotLeft"
            :x2="width - plotRight"
            :y1="grid.y"
            :y2="grid.y"
            stroke="var(--color-border)"
            stroke-width="1"
            stroke-dasharray="2 4"
        />
        <text
            :x="plotLeft - 8"
            :y="grid.y + 3"
            text-anchor="end"
            font-size="10"
            fill="var(--color-muted-foreground)"
            class="hidden sm:block"
        >
          {{ formatCompactCurrency(grid.value) }}
        </text>
      </g>

      <path v-if="areaPath" :d="areaPath" fill="url(#interest-area-fill)" />
      <polyline
          v-if="linePoints"
          :points="linePoints"
          fill="none"
          stroke="var(--primary)"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
      />

      <circle
          v-if="lastPoint"
          :cx="lastPoint.x"
          :cy="lastPoint.y"
          r="3.5"
          fill="var(--primary)"
          stroke="var(--color-card)"
          stroke-width="2"
      />

      <text
          v-for="(point, index) in points"
          :key="`label-${point.label}`"
          :x="point.x"
          :y="height - 8"
          text-anchor="middle"
          font-size="10"
          fill="var(--color-muted-foreground)"
          :class="index % 2 === 0 || index === points.length - 1 ? '' : 'hidden sm:block'"
      >
        {{ point.label }}
      </text>
    </svg>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { formatCompactCurrency, formatCurrency, formatRate } from '~/lib/format'

const props = defineProps({
  data: { type: Array, default: () => [] },
  balance: { type: Number, default: 0 },
  rate: { type: Number, default: 0 },
})

const width = 640
const height = 190
const plotTop = 14
const plotBottom = 158
const plotLeft = 56
const plotRight = 16

const total = computed(() => Number(props.data.at(-1)?.interest ?? 0))
const maxValue = computed(() => Math.max(total.value, 1))

const points = computed(() => {
  const count = props.data.length
  if (!count) return []
  const usableWidth = width - plotLeft - plotRight
  const usableHeight = plotBottom - plotTop

  return props.data.map((point, index) => ({
    label: point.label,
    interest: Number(point.interest) || 0,
    x: count === 1 ? plotLeft + usableWidth / 2 : plotLeft + (index / (count - 1)) * usableWidth,
    y: plotBottom - ((Number(point.interest) || 0) / maxValue.value) * usableHeight,
  }))
})

const linePoints = computed(() => points.value.map((point) => `${point.x},${point.y}`).join(' '))
const lastPoint = computed(() => points.value.at(-1) ?? null)

const areaPath = computed(() => {
  if (!points.value.length) return ''
  const start = points.value[0]
  const end = points.value.at(-1)
  return `M ${start.x},${plotBottom} L ${linePoints.value.replaceAll(' ', ' L ')} L ${end.x},${plotBottom} Z`
})

const gridLines = computed(() => {
  const steps = 3
  return Array.from({ length: steps }, (_, index) => {
    const value = (maxValue.value * index) / (steps - 1)
    return {
      value,
      y: plotBottom - ((value / maxValue.value) * (plotBottom - plotTop)),
    }
  })
})
</script>
