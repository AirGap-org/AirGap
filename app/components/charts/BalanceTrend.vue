<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-foreground">Évolution du solde</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">Solde cumulé sur la période.</p>
      </div>
      <p class="text-sm tabular-nums text-muted-foreground">
        <span class="font-medium text-foreground">{{ activePoint?.label || '—' }}</span>
        <span class="ml-2 font-semibold" :style="{ color: 'var(--positive)' }">{{ formatCurrency(activePoint?.balance ?? 0) }}</span>
      </p>
    </div>

    <svg
        :viewBox="`0 0 ${width} ${height}`"
        class="mt-2 h-auto w-full"
        role="img"
        :aria-label="`Évolution du solde, de ${formatCurrency(points[0]?.balance ?? 0)} à ${formatCurrency(lastPoint?.balance ?? 0)}.`"
        @mouseleave="hovered = null"
    >
      <defs>
        <linearGradient id="balance-area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--positive)" stop-opacity="0.20" />
          <stop offset="100%" stop-color="var(--positive)" stop-opacity="0" />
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
          {{ formatCompact(grid.value) }}
        </text>
      </g>

      <path v-if="areaPath" :d="areaPath" fill="url(#balance-area-fill)" />
      <polyline
          v-if="linePoints"
          :points="linePoints"
          fill="none"
          stroke="var(--positive)"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
      />

      <line
          v-if="hovered !== null && points[hovered]"
          :x1="points[hovered].x"
          :x2="points[hovered].x"
          :y1="plotTop"
          :y2="plotBottom"
          stroke="var(--color-border)"
          stroke-width="1"
      />

      <circle
          v-if="lastPoint"
          :cx="lastPoint.x"
          :cy="lastPoint.y"
          r="3.5"
          fill="var(--positive)"
          stroke="var(--color-card)"
          stroke-width="2"
      />

      <rect
          v-for="(point, index) in points"
          :key="point.label"
          :x="point.x - hoverWidth / 2"
          :y="plotTop"
          :width="hoverWidth"
          :height="plotBottom - plotTop"
          fill="transparent"
          @mouseenter="hovered = index"
      />

      <text
          v-for="(point, index) in points"
          :key="`label-${point.label}`"
          :x="point.x"
          :y="height - 8"
          text-anchor="middle"
          font-size="10"
          fill="var(--color-muted-foreground)"
          :class="shouldShowLabel(index) ? '' : 'hidden sm:block'"
      >
        {{ point.label }}
      </text>
    </svg>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  data: { type: Array, default: () => [] },
})

const width = 640
const height = 200
const plotTop = 14
const plotBottom = 168
const plotLeft = 56
const plotRight = 16

const hovered = ref(null)

const values = computed(() => props.data.map((point) => Number(point.balance) || 0))
const minValue = computed(() => {
  if (!values.value.length) return 0
  const min = Math.min(...values.value)
  const max = Math.max(...values.value)
  if (min === max) return min - 1
  const padding = (max - min) * 0.12
  return min - padding
})
const maxValue = computed(() => {
  if (!values.value.length) return 1
  const min = Math.min(...values.value)
  const max = Math.max(...values.value)
  if (min === max) return max + 1
  const padding = (max - min) * 0.12
  return max + padding
})

const points = computed(() => {
  const count = props.data.length
  if (!count) return []
  const usableWidth = width - plotLeft - plotRight
  const usableHeight = plotBottom - plotTop
  const range = maxValue.value - minValue.value || 1
  return props.data.map((point, index) => {
    const balance = Number(point.balance) || 0
    return {
      label: point.label,
      balance,
      x: count === 1 ? plotLeft + usableWidth / 2 : plotLeft + (index / (count - 1)) * usableWidth,
      y: plotBottom - ((balance - minValue.value) / range) * usableHeight,
    }
  })
})

const linePoints = computed(() => points.value.map((point) => `${point.x},${point.y}`).join(' '))
const lastPoint = computed(() => points.value.at(-1) ?? null)
const activePoint = computed(() => hovered.value !== null ? points.value[hovered.value] : lastPoint.value)
const hoverWidth = computed(() => points.value.length > 1 ? (width - plotLeft - plotRight) / (points.value.length - 1) : width - plotLeft - plotRight)

const areaPath = computed(() => {
  if (!points.value.length) return ''
  const start = points.value[0]
  const end = points.value.at(-1)
  return `M ${start.x},${plotBottom} L ${linePoints.value.replaceAll(' ', ' L ')} L ${end.x},${plotBottom} Z`
})

const gridLines = computed(() => {
  const steps = 3
  const range = maxValue.value - minValue.value
  return Array.from({ length: steps }, (_, index) => {
    const value = minValue.value + (range * index) / (steps - 1)
    return {
      value,
      y: plotBottom - ((value - minValue.value) / (range || 1)) * (plotBottom - plotTop),
    }
  })
})

function shouldShowLabel(index) {
  return points.value.length <= 7 || index % 2 === 0 || index === points.value.length - 1
}

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
}).format(Number(value) || 0)

const formatCompact = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
}).format(Number(value) || 0)
</script>
