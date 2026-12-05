<template>
  <div class="flex h-full flex-col">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-foreground">Dépenses par catégorie</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">{{ monthLabel }}</p>
      </div>
      <p class="text-lg font-semibold tabular-nums" :style="{ color: 'var(--negative)' }">
        {{ formatCurrency(total) }}
      </p>
    </div>

    <ul v-if="data.length" class="mt-5 flex-1 space-y-4">
      <li v-for="(item, index) in data" :key="item.name">
        <div class="flex items-center justify-between gap-3 text-[13px]">
          <span class="truncate text-foreground">{{ item.name }}</span>
          <span class="shrink-0 tabular-nums text-muted-foreground">{{ formatCurrency(item.amount) }}</span>
        </div>
        <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
              class="h-full rounded-full transition-[width] duration-300"
              :style="{ width: `${item.share}%`, backgroundColor: 'var(--negative)', opacity: Math.max(0.45, 0.95 - index * 0.12) }"
          />
        </div>
      </li>
    </ul>

    <EmptyState
        v-else
        :icon="Tags"
        title="Aucune dépense"
        description="Rien à répartir sur cette période."
    />
  </div>
</template>

<script setup>
import { Tags } from 'lucide-vue-next'

defineProps({
  data: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  monthLabel: { type: String, default: '' },
})

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
}).format(Number(value) || 0)
</script>
