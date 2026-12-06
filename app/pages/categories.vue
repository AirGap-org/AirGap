<template>
  <div>
    <PageHeader title="Catégories" description="Organisez vos revenus et dépenses.">
      <template #actions>
        <button type="button" class="btn btn-primary h-9" @click="openCreate">
          <Plus class="h-4 w-4" />
          Nouvelle catégorie
        </button>
      </template>
    </PageHeader>

    <div v-if="loading" class="grid gap-4 lg:grid-cols-2">
      <div class="card h-64 animate-pulse" />
      <div class="card h-64 animate-pulse" />
    </div>

    <div v-else class="grid gap-4 lg:grid-cols-2 lg:items-start">
      <section class="card overflow-hidden">
        <div class="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 class="section-title">Personnalisées</h2>
          <span class="text-xs text-muted-foreground">{{ userCategories.length }}</span>
        </div>

        <EmptyState
            v-if="!userCategories.length"
            :icon="Tag"
            title="Aucune catégorie personnelle"
            description="Créez une catégorie pour affiner votre suivi."
        >
          <button type="button" class="btn btn-primary mt-1" @click="openCreate">
            <Plus class="h-4 w-4" />
            Créer une catégorie
          </button>
        </EmptyState>

        <ul v-else class="divide-y divide-border">
          <li v-for="category in userCategories" :key="category.id" class="flex items-center justify-between gap-3 px-5" :style="{ paddingTop: 'var(--row-py)', paddingBottom: 'var(--row-py)' }">
            <div class="flex min-w-0 items-center gap-2.5">
              <span class="h-2 w-2 shrink-0 rounded-full" :class="category.typeTransaction === 'revenu' ? 'bg-positive' : 'bg-negative'" />
              <span class="truncate text-sm text-foreground">{{ category.name }}</span>
              <Badge
                  class="shrink-0"
                  :tone="category.typeTransaction === 'revenu' ? 'positive' : 'negative'"
              >
                {{ category.typeTransaction === 'revenu' ? 'Revenu' : 'Dépense' }}
              </Badge>
            </div>

            <div class="flex shrink-0 items-center gap-1">
              <button
                  type="button"
                  class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  aria-label="Modifier la catégorie"
                  @click="openEdit(category)"
              >
                <SquarePen class="h-4 w-4" />
              </button>
              <button
                  type="button"
                  class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-negative"
                  aria-label="Supprimer la catégorie"
                  @click="remove(category)"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="card overflow-hidden">
        <div class="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 class="section-title">Système</h2>
          <span class="text-xs text-muted-foreground">{{ defaultCategories.length }}</span>
        </div>
        <ul class="divide-y divide-border">
          <li v-for="category in defaultCategories" :key="category.id" class="flex items-center justify-between gap-3 px-5 opacity-80" :style="{ paddingTop: 'var(--row-py)', paddingBottom: 'var(--row-py)' }">
            <div class="flex min-w-0 items-center gap-2.5">
              <span class="h-2 w-2 shrink-0 rounded-full" :class="category.typeTransaction === 'revenu' ? 'bg-positive' : category.typeTransaction === 'depense' ? 'bg-negative' : 'bg-muted-foreground'" />
              <span class="truncate text-sm text-foreground">{{ category.name }}</span>
            </div>
            <span class="shrink-0 text-xs text-muted-foreground">
              {{ { revenu: 'Revenu', depense: 'Dépense', non_categorise: 'Non catégorisé' }[category.typeTransaction] }}
            </span>
          </li>
        </ul>
      </section>
    </div>

    <CategorieModal
        v-model="showModal"
        :category="selectedCategory"
        @category-added="onSaved"
        @category-updated="onSaved"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { Plus, SquarePen, Tag, Trash2 } from 'lucide-vue-next'
import Badge from '~/components/Badge.vue'
import { useToast } from '~/composables/useToast'
import { useConfirm } from '~/composables/useConfirm'

useHead({ title: 'AirGap | Catégories' })
definePageMeta({ middleware: ['authenticated'] })

const dataVersion = useState('data-version', () => 0)
const { show } = useToast()
const { confirm } = useConfirm()
const loading = ref(true)
const categories = ref([])
const showModal = ref(false)
const selectedCategory = ref(null)

const defaultCategories = computed(() => categories.value.filter((category) => category.isDefault))
const userCategories = computed(() => categories.value.filter((category) => !category.isDefault))

onMounted(loadCategories)
watch(dataVersion, loadCategories)

async function loadCategories() {
  loading.value = true
  try {
    const response = await $fetch('/api/categories')
    categories.value = response.categories || response || []
  } finally {
    loading.value = false
  }
}

function openCreate() {
  selectedCategory.value = null
  showModal.value = true
}

function openEdit(category) {
  selectedCategory.value = { ...category }
  showModal.value = true
}

async function onSaved() {
  showModal.value = false
  await loadCategories()
  notify('Catégorie enregistrée.', 'positive')
}

async function remove(category) {
  const accepted = await confirm({
    title: 'Supprimer la catégorie',
    description: `« ${category.name} » sera définitivement supprimée.`,
    confirmLabel: 'Supprimer',
    tone: 'danger',
  })
  if (!accepted) return

  try {
    await $fetch(`/api/categories/${category.id}`, { method: 'DELETE' })
    categories.value = categories.value.filter((item) => item.id !== category.id)
    notify('Catégorie supprimée.', 'positive')
  } catch {
    notify('Impossible de supprimer : elle est peut-être utilisée.', 'negative')
  }
}

function notify(message, tone = 'default') {
  show(message, { tone })
}
</script>
