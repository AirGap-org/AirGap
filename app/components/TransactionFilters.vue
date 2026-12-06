<template>
  <div class="mb-4 space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-[200px] flex-1">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
            :value="search"
            type="search"
            class="input-base pl-9"
            placeholder="Rechercher…"
            aria-label="Rechercher une transaction"
            @input="emit('update:search', $event.target.value)"
        >
      </div>

      <div class="flex shrink-0 gap-1 rounded-lg border border-border bg-muted p-1" role="group" aria-label="Type de transaction">
        <button
            v-for="filter in typeFilters"
            :key="filter.value"
            type="button"
            class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
            :class="filters.type === filter.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
            :aria-pressed="filters.type === filter.value"
            @click="update({ type: filter.value })"
        >
          {{ filter.label }}
        </button>
      </div>

      <button
          type="button"
          class="btn btn-outline h-9"
          :class="activeCount ? 'border-primary/40 text-foreground' : ''"
          :aria-expanded="advancedOpen"
          aria-controls="transaction-advanced-filters"
          @click="advancedOpen = !advancedOpen"
      >
        <SlidersHorizontal class="h-4 w-4" />
        Filtres
        <span v-if="activeCount" class="badge border-primary/30 bg-primary/10 text-primary-700">{{ activeCount }}</span>
      </button>

      <span class="shrink-0 text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
        {{ resultCount }} / {{ totalCount }}
      </span>
    </div>

    <div
        v-if="advancedOpen"
        id="transaction-advanced-filters"
        class="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div class="sm:col-span-2">
        <span class="mb-1.5 block text-[13px] font-medium text-foreground">Période</span>
        <div class="flex flex-wrap gap-1 rounded-lg border border-border bg-muted p-1" role="group" aria-label="Période">
          <button
              v-for="option in periodOptions"
              :key="option.value"
              type="button"
              class="cursor-pointer rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors"
              :class="filters.period === option.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              :aria-pressed="filters.period === option.value"
              @click="setPeriod(option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 sm:col-span-2">
        <div>
          <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="filter-amount-min">Montant min.</label>
          <input
              id="filter-amount-min"
              :value="filters.minAmount ?? ''"
              type="number"
              min="0"
              step="0.01"
              class="input-base tabular-nums"
              placeholder="0 €"
              @input="setAmount('minAmount', $event)"
          >
        </div>
        <div>
          <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="filter-amount-max">Montant max.</label>
          <input
              id="filter-amount-max"
              :value="filters.maxAmount ?? ''"
              type="number"
              min="0"
              step="0.01"
              class="input-base tabular-nums"
              placeholder="Sans limite"
              @input="setAmount('maxAmount', $event)"
          >
        </div>
      </div>

      <div v-if="filters.period === 'custom'" class="grid grid-cols-2 gap-3 sm:col-span-2 lg:col-span-4">
        <div>
          <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="filter-date-from">Du</label>
          <input
              id="filter-date-from"
              :value="filters.from"
              type="date"
              class="input-base"
              @input="update({ from: $event.target.value })"
          >
        </div>
        <div>
          <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="filter-date-to">Au</label>
          <input
              id="filter-date-to"
              :value="filters.to"
              type="date"
              class="input-base"
              @input="update({ to: $event.target.value })"
          >
        </div>
      </div>

      <div>
        <span class="mb-1.5 block text-[13px] font-medium text-foreground">Catégories</span>
        <Popover>
          <PopoverTrigger as-child>
            <button type="button" class="input-base justify-between text-left" aria-label="Filtrer par catégories">
              <span class="truncate">{{ categoryLabel }}</span>
              <ChevronDown class="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent class="w-64 bg-popover p-2" align="start">
            <div class="max-h-64 space-y-0.5 overflow-y-auto">
              <label class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                <input
                    type="checkbox"
                    class="h-4 w-4 cursor-pointer accent-primary"
                    :checked="filters.categoryIds.includes('none')"
                    @change="toggleCategory('none')"
                >
                <span class="truncate italic text-muted-foreground">Non catégorisées</span>
              </label>
              <label
                  v-for="category in categories"
                  :key="category.id"
                  class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
              >
                <input
                    type="checkbox"
                    class="h-4 w-4 cursor-pointer accent-primary"
                    :checked="filters.categoryIds.includes(String(category.id))"
                    @change="toggleCategory(String(category.id))"
                >
                <span class="truncate">{{ category.name }}</span>
              </label>
            </div>
            <div class="mt-2 flex items-center justify-between border-t border-border pt-2">
              <button type="button" class="btn btn-ghost h-7 px-2 text-[13px]" @click="update({ categoryIds: [] })">
                Tout effacer
              </button>
              <span class="text-[11px] text-muted-foreground">{{ filters.categoryIds.length }} sélectionnée(s)</span>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div class="flex items-end">
        <button type="button" class="btn btn-ghost h-9 w-full" @click="clearAll">
          <RotateCcw class="h-4 w-4" />
          Réinitialiser
        </button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Vues</span>
      <button
          v-for="view in views"
          :key="view.id"
          type="button"
          class="badge cursor-pointer gap-1 transition-colors hover:border-primary/40 hover:text-foreground"
          :class="view.builtin ? 'bg-muted/60' : 'bg-card'"
          @click="emit('apply-view', view)"
      >
        {{ view.name }}
        <span
            v-if="!view.builtin"
            role="button"
            tabindex="0"
            class="-mr-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-negative"
            :aria-label="`Supprimer la vue ${view.name}`"
            @click.stop="emit('delete-view', view)"
            @keydown.enter.stop="emit('delete-view', view)"
        >
          <X class="h-3 w-3" />
        </span>
      </button>
      <button type="button" class="btn btn-ghost h-7 px-2 text-[13px]" @click="openSave">
        <Plus class="h-3.5 w-3.5" />
        Enregistrer la vue
      </button>

      <span v-if="activeCount" class="ml-auto flex flex-wrap items-center gap-1.5">
        <button
            v-for="chip in activeChips"
            :key="chip.key"
            type="button"
            class="badge cursor-pointer gap-1 border-primary/30 bg-primary/5 text-foreground hover:bg-primary/10"
            :aria-label="`Retirer le filtre ${chip.label}`"
            @click="removeChip(chip)"
        >
          {{ chip.label }}
          <X class="h-3 w-3" />
        </button>
        <button type="button" class="text-[12px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" @click="clearAll">
          Tout effacer
        </button>
      </span>
    </div>

    <AppModal v-model="saveOpen" title="Enregistrer la vue" description="Le nom et les filtres actifs seront conservés dans ce navigateur.">
      <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="view-name">Nom de la vue</label>
      <input
          id="view-name"
          v-model="viewName"
          data-autofocus
          type="text"
          maxlength="40"
          class="input-base"
          placeholder="Ex. Dépenses du trimestre"
          @keydown.enter.prevent="confirmSave"
      >
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="saveOpen = false">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="!viewName.trim()" @click="confirmSave">
          Enregistrer
        </button>
      </template>
    </AppModal>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ChevronDown, Plus, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-vue-next'
import { createDefaultFilters, countActiveFilters, UNCATEGORIZED_FILTER } from '~/lib/transactionFilters'

const props = defineProps({
  search: { type: String, default: '' },
  filters: { type: Object, required: true },
  categories: { type: Array, default: () => [] },
  views: { type: Array, default: () => [] },
  resultCount: { type: Number, default: 0 },
  totalCount: { type: Number, default: 0 },
})

const emit = defineEmits(['update:search', 'update:filters', 'apply-view', 'save-view', 'delete-view'])

const advancedOpen = ref(countActiveFilters(props.filters) > 0)
const saveOpen = ref(false)
const viewName = ref('')

const typeFilters = [
  { value: 'all', label: 'Tout' },
  { value: 'revenu', label: 'Revenus' },
  { value: 'depense', label: 'Dépenses' },
]

const periodOptions = [
  { value: 'all', label: 'Tout' },
  { value: 'month', label: 'Mois' },
  { value: 'quarter', label: 'Trimestre' },
  { value: 'year', label: 'Année' },
  { value: 'custom', label: 'Perso' },
]

const periodLabels = {
  all: 'Toute la période',
  month: 'Ce mois',
  quarter: 'Ce trimestre',
  year: 'Cette année',
}

const activeCount = computed(() => countActiveFilters(props.filters))

const categoryLabel = computed(() => {
    const count = props.filters.categoryIds.length
    if (count === 0) return 'Toutes'
    if (count === 1) {
        const id = props.filters.categoryIds[0]
        if (id === UNCATEGORIZED_FILTER) return 'Non catégorisées'
        return props.categories.find((category) => String(category.id) === id)?.name ?? '1 catégorie'
    }
    return `${count} catégories`
})

const activeChips = computed(() => {
    const chips = []

    if (props.filters.type !== 'all') {
        chips.push({ key: 'type', kind: 'type', label: props.filters.type === 'revenu' ? 'Revenus' : 'Dépenses' })
    }

    if (props.filters.period !== 'all') {
        const label = props.filters.period === 'custom'
            ? `Du ${formatDate(props.filters.from) || '…'} au ${formatDate(props.filters.to) || '…'}`
            : periodLabels[props.filters.period]
        chips.push({ key: 'period', kind: 'period', label })
    }

    for (const id of props.filters.categoryIds) {
        const name = id === UNCATEGORIZED_FILTER
            ? 'Non catégorisées'
            : props.categories.find((category) => String(category.id) === id)?.name ?? 'Catégorie'
        chips.push({ key: `category-${id}`, kind: 'category', value: id, label: name })
    }

    if (props.filters.minAmount !== null) {
        chips.push({ key: 'min', kind: 'min', label: `≥ ${formatCurrency(props.filters.minAmount)}` })
    }

    if (props.filters.maxAmount !== null) {
        chips.push({ key: 'max', kind: 'max', label: `≤ ${formatCurrency(props.filters.maxAmount)}` })
    }

    return chips
})

function update(patch) {
    emit('update:filters', { ...props.filters, ...patch })
}

function setPeriod(period) {
    if (period === 'custom') {
        update({ period })
        return
    }
    update({ period, from: '', to: '' })
}

function setAmount(key, event) {
    const raw = event.target.value
    update({ [key]: raw === '' ? null : Math.max(0, Number(raw) || 0) })
}

function toggleCategory(id) {
    const current = props.filters.categoryIds
    const next = current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id]
    update({ categoryIds: next })
}

function removeChip(chip) {
    if (chip.kind === 'type') update({ type: 'all' })
    else if (chip.kind === 'period') update({ period: 'all', from: '', to: '' })
    else if (chip.kind === 'category') update({ categoryIds: props.filters.categoryIds.filter((value) => value !== chip.value) })
    else if (chip.kind === 'min') update({ minAmount: null })
    else if (chip.kind === 'max') update({ maxAmount: null })
}

function clearAll() {
    emit('update:filters', createDefaultFilters())
    emit('update:search', '')
}

function openSave() {
    viewName.value = ''
    saveOpen.value = true
}

function confirmSave() {
    const name = viewName.value.trim()
    if (!name) return
    emit('save-view', name)
    saveOpen.value = false
}

function formatDate(value) {
    if (!value) return ''
    const date = new Date(`${value}T00:00:00`)
    if (Number.isNaN(date.getTime())) return value
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(date)
}

function formatCurrency(value) {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value)
}
</script>
