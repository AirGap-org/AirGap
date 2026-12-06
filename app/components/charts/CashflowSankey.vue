<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-foreground">Cashflow</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">Des revenus vers les dépenses.</p>
      </div>
      <span
          class="badge"
          :class="savings >= 0 ? 'border-positive/30 text-positive' : 'border-negative/30 text-negative'"
      >
        Taux d'épargne {{ formatRate(savingsRate) }}
      </span>
    </div>

    <div class="mt-2 flex h-5 items-center gap-2 truncate text-xs text-muted-foreground">
      <template v-if="hoveredNode">
        <span class="font-medium text-foreground">{{ hoveredNode.name }}</span>
        <span class="tabular-nums" :style="{ color: colorFor(hoveredNode.kind) }">{{ formatCurrency(hoveredNode.amount) }}</span>
        <span>· {{ formatRate(hoveredShare) }} du flux</span>
      </template>
      <template v-else>
        <span>Revenus <span class="tabular-nums text-foreground">{{ formatCurrency(totalIncome) }}</span></span>
        <span>·</span>
        <span>Dépenses <span class="tabular-nums text-foreground">{{ formatCurrency(totalExpense) }}</span></span>
      </template>
    </div>

    <!-- Desktop : Sankey -->
    <svg
        v-if="hasFlow"
        class="mt-4 hidden h-auto w-full md:block"
        viewBox="0 0 800 500"
        role="img"
        :aria-label="`Cashflow : ${formatCurrency(totalIncome)} de revenus vers ${formatCurrency(totalExpense)} de dépenses.`"
        @mouseleave="hovered = null"
    >
      <g class="pointer-events-none">
        <path
            v-for="link in links"
            :key="link.id"
            :d="link.path"
            :fill="colorFor(link.kind)"
            class="transition-opacity duration-150"
            :style="{ opacity: linkOpacity(link.nodeId, link.kind) }"
        />
      </g>

      <g
          class="cursor-default"
          @mouseenter="hovered = 'center'"
          @mouseleave="hovered = null"
      >
        <rect
            :x="centerBarX"
            :y="centerY"
            :width="centerBarWidth"
            :height="centerHeight"
            rx="3"
            fill="var(--color-muted-foreground)"
            opacity="0.28"
        />
        <text
            :x="centerBarX + centerBarWidth / 2"
            :y="centerY - 12"
            text-anchor="middle"
            font-size="13"
            fill="var(--color-foreground)"
        >
          Budget
        </text>
        <text
            :x="centerBarX + centerBarWidth / 2"
            :y="centerY + centerHeight + 18"
            text-anchor="middle"
            font-size="11"
            fill="var(--color-muted-foreground)"
        >
          {{ formatCurrency(total) }}
        </text>
      </g>

      <g
          v-for="(node, index) in sourceNodes"
          :key="node.id"
          class="cursor-default"
          @mouseenter="hovered = node.id"
          @mouseleave="hovered = null"
      >
        <rect
            :x="sourceBarX"
            :y="node.y"
            :width="barWidth"
            :height="Math.max(node.h - 2, 1)"
            rx="3"
            :fill="colorFor(node.kind)"
        />
        <text
            :x="sourceBarX - 10"
            :y="sourceLabels[index].y + (sourceLabels[index].showAmount ? -2 : 3)"
            text-anchor="end"
            font-size="13"
            fill="var(--color-foreground)"
        >
          {{ truncate(node.name) }}
        </text>
        <text
            v-if="sourceLabels[index].showAmount"
            :x="sourceBarX - 10"
            :y="sourceLabels[index].y + 13"
            text-anchor="end"
            font-size="11"
            fill="var(--color-muted-foreground)"
        >
          {{ formatCurrency(node.amount) }}
        </text>
        <title>{{ node.name }} · {{ formatCurrency(node.amount) }}</title>
      </g>

      <g
          v-for="(node, index) in destinationNodes"
          :key="node.id"
          class="cursor-default"
          @mouseenter="hovered = node.id"
          @mouseleave="hovered = null"
      >
        <rect
            :x="expenseBarX"
            :y="node.y"
            :width="barWidth"
            :height="Math.max(node.h - 2, 1)"
            rx="3"
            :fill="colorFor(node.kind)"
        />
        <text
            :x="expenseBarX + barWidth + 10"
            :y="destinationLabels[index].y + (destinationLabels[index].showAmount ? -2 : 3)"
            font-size="13"
            fill="var(--color-foreground)"
        >
          {{ truncate(node.name) }}
        </text>
        <text
            v-if="destinationLabels[index].showAmount"
            :x="expenseBarX + barWidth + 10"
            :y="destinationLabels[index].y + 13"
            font-size="11"
            fill="var(--color-muted-foreground)"
        >
          {{ formatCurrency(node.amount) }}
        </text>
        <title>{{ node.name }} · {{ formatCurrency(node.amount) }}</title>
      </g>
    </svg>

    <!-- Mobile : version simplifiée -->
    <div v-if="hasFlow" class="mt-4 space-y-5 md:hidden">
      <div>
        <p class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Revenus</p>
        <ul class="mt-2 space-y-2">
          <li v-for="node in mobileSources" :key="node.name">
            <div class="flex items-center justify-between gap-3 text-[13px]">
              <span class="truncate text-foreground">{{ node.name }}</span>
              <span class="shrink-0 tabular-nums" :style="{ color: 'var(--positive)' }">+ {{ formatCurrency(node.amount) }}</span>
            </div>
            <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div class="h-full rounded-full" :style="{ width: `${share(node.amount)}%`, backgroundColor: 'var(--positive)' }" />
            </div>
          </li>
        </ul>
      </div>

      <div class="flex items-center justify-between rounded-lg border border-border bg-muted px-3 py-2">
        <span class="text-[13px] font-medium text-foreground">Budget</span>
        <span class="text-[13px] font-medium tabular-nums text-foreground">{{ formatCurrency(total) }}</span>
      </div>

      <div>
        <p class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Dépenses</p>
        <ul class="mt-2 space-y-2">
          <li v-for="node in mobileExpenses" :key="node.name">
            <div class="flex items-center justify-between gap-3 text-[13px]">
              <span class="truncate text-foreground">{{ node.name }}</span>
              <span class="shrink-0 tabular-nums" :style="{ color: 'var(--negative)' }">- {{ formatCurrency(node.amount) }}</span>
            </div>
            <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div class="h-full rounded-full" :style="{ width: `${share(node.amount)}%`, backgroundColor: 'var(--negative)' }" />
            </div>
          </li>
        </ul>
      </div>

      <div v-if="savings > 0" class="flex items-center justify-between text-[13px]">
        <span class="text-muted-foreground">Épargne</span>
        <span class="font-medium tabular-nums" :style="{ color: 'var(--accent-500)' }">+ {{ formatCurrency(savings) }}</span>
      </div>
    </div>

    <div v-else class="mt-4 flex flex-col items-center justify-center gap-2 py-10 text-center">
      <ArrowRightLeft class="h-6 w-6 text-muted-foreground" />
      <p class="text-sm font-medium text-foreground">Aucun flux</p>
      <p class="text-sm text-muted-foreground">Ajoutez des revenus et des dépenses pour voir le cashflow.</p>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ArrowRightLeft } from 'lucide-vue-next'

const props = defineProps({
  sources: { type: Array, default: () => [] },
  expenses: { type: Array, default: () => [] },
})

const plotTop = 50
const plotBottom = 456
const usable = plotBottom - plotTop
const centerRatio = 0.72
const centerHeight = usable * centerRatio
const centerY = plotTop + (usable - centerHeight) / 2
const nodeGap = 6
const sourceBarX = 158
const barWidth = 10
const centerBarX = 420
const centerBarWidth = 12
const expenseBarX = 640
const midGap = 8
const incomingMidX = (sourceBarX + barWidth + centerBarX) / 2
const outgoingMidX = (centerBarX + centerBarWidth + expenseBarX) / 2

const hovered = ref(null)

const totalIncome = computed(() => props.sources.reduce((sum, item) => sum + Number(item.amount || 0), 0))
const totalExpense = computed(() => props.expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0))
const savings = computed(() => totalIncome.value - totalExpense.value)
const savingsRate = computed(() => totalIncome.value > 0 ? (savings.value / totalIncome.value) * 100 : 0)
const total = computed(() => Math.max(totalIncome.value, totalExpense.value))
const hasFlow = computed(() => total.value > 0)

const sourceNodes = computed(() => layout([
  ...props.sources.map((item) => ({ ...item, kind: 'income' })),
  ...(totalExpense.value > totalIncome.value
      ? [{ name: 'Déficit', amount: totalExpense.value - totalIncome.value, kind: 'deficit' }]
      : []),
]))

const destinationNodes = computed(() => layout([
  ...props.expenses.map((item) => ({ ...item, kind: 'expense' })),
  ...(totalIncome.value > totalExpense.value
      ? [{ name: 'Épargne', amount: totalIncome.value - totalExpense.value, kind: 'savings' }]
      : []),
]))

const sourceLabels = computed(() => layoutLabels(sourceNodes.value))
const destinationLabels = computed(() => layoutLabels(destinationNodes.value))

function layoutLabels(nodes) {
  const minGap = 20
  const labels = nodes.map((node) => ({ y: node.y + node.h / 2, showAmount: node.h > 26 }))

  for (let index = 1; index < labels.length; index++) {
    if (labels[index].y < labels[index - 1].y + minGap) {
      labels[index].y = labels[index - 1].y + minGap
    }
  }

  const maxY = plotBottom - 4
  if (labels.length && labels.at(-1).y > maxY) {
    const overflow = labels.at(-1).y - maxY
    for (const label of labels) label.y -= overflow
  }

  for (let index = labels.length - 2; index >= 0; index--) {
    if (labels[index].y > labels[index + 1].y - minGap) {
      labels[index].y = labels[index + 1].y - minGap
    }
  }

  return labels
}

function layout(nodes) {
  const sum = nodes.reduce((total, node) => total + Number(node.amount || 0), 0)
  const count = nodes.length
  const available = usable - nodeGap * Math.max(count - 1, 0)
  let y = plotTop
  return nodes.map((node, index) => {
    const h = sum > 0 ? (Number(node.amount || 0) / sum) * available : 0
    const item = { ...node, id: `${node.kind}-${index}`, y, h }
    y += h + nodeGap
    return item
  })
}

function ribbon3(x1, y1, h1, x2, y2, h2, x3, y3, h3) {
  const first = (x1 + x2) / 2
  const second = (x2 + x3) / 2
  return `M ${x1} ${y1} C ${first} ${y1}, ${first} ${y2}, ${x2} ${y2} C ${second} ${y2}, ${second} ${y3}, ${x3} ${y3} L ${x3} ${y3 + h3} C ${second} ${y3 + h3}, ${second} ${y2 + h2}, ${x2} ${y2 + h2} C ${first} ${y2 + h2}, ${first} ${y1 + h1}, ${x1} ${y1 + h1} Z`
}

const links = computed(() => {
  const totalValue = total.value || 1
  const sourceCount = sourceNodes.value.length
  const destinationCount = destinationNodes.value.length
  const incomingMidAvailable = centerHeight - midGap * Math.max(sourceCount - 1, 0)
  const outgoingMidAvailable = centerHeight - midGap * Math.max(destinationCount - 1, 0)

  let incomingCenterOffset = 0
  let incomingMidOffset = 0
  const incoming = sourceNodes.value.map((node) => {
    const ratio = Number(node.amount || 0) / totalValue
    const centerBandHeight = ratio * centerHeight
    const midBandHeight = ratio * incomingMidAvailable
    const link = {
      id: `source-${node.id}`,
      nodeId: node.id,
      kind: node.kind,
      path: ribbon3(
          sourceBarX + barWidth, node.y, node.h,
          incomingMidX, centerY + incomingMidOffset, midBandHeight,
          centerBarX, centerY + incomingCenterOffset, centerBandHeight,
      ),
    }
    incomingCenterOffset += centerBandHeight
    incomingMidOffset += midBandHeight + midGap
    return link
  })

  let outgoingCenterOffset = 0
  let outgoingMidOffset = 0
  const outgoing = destinationNodes.value.map((node) => {
    const ratio = Number(node.amount || 0) / totalValue
    const centerBandHeight = ratio * centerHeight
    const midBandHeight = ratio * outgoingMidAvailable
    const link = {
      id: `destination-${node.id}`,
      nodeId: node.id,
      kind: node.kind,
      path: ribbon3(
          centerBarX + centerBarWidth, centerY + outgoingCenterOffset, centerBandHeight,
          outgoingMidX, centerY + outgoingMidOffset, midBandHeight,
          expenseBarX, node.y, node.h,
      ),
    }
    outgoingCenterOffset += centerBandHeight
    outgoingMidOffset += midBandHeight + midGap
    return link
  })

  return [...incoming, ...outgoing]
})

const hoveredNode = computed(() => {
  if (!hovered.value || hovered.value === 'center') return null
  return [...sourceNodes.value, ...destinationNodes.value].find((node) => node.id === hovered.value) ?? null
})

const hoveredShare = computed(() => {
  if (!hoveredNode.value || total.value <= 0) return 0
  return (hoveredNode.value.amount / total.value) * 100
})

function linkOpacity(nodeId, kind) {
  if (hovered.value === null) return kind === 'income' ? 0.24 : 0.20
  if (hovered.value === 'center' || hovered.value === nodeId) return 0.5
  return 0.04
}

function colorFor(kind) {
  if (kind === 'savings') return 'var(--accent-500)'
  if (kind === 'deficit') return 'var(--negative)'
  if (kind === 'income') return 'var(--positive)'
  return 'var(--negative)'
}

const mobileSources = computed(() => props.sources.slice(0, 3))
const mobileExpenses = computed(() => props.expenses.slice(0, 3))

function share(amount) {
  if (total.value <= 0) return 0
  return Math.max((Number(amount || 0) / total.value) * 100, 2)
}

function truncate(name) {
  return name.length > 20 ? `${name.slice(0, 19)}…` : name
}

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
}).format(Number(value) || 0)

const formatRate = (value) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} %`
</script>
