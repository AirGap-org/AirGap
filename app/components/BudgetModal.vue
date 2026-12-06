<template>
  <AppModal
      :model-value="modelValue"
      :title="isEditing ? 'Modifier le budget' : 'Nouveau budget'"
      description="Définissez une enveloppe et la catégorie à suivre."
      @update:model-value="$emit('update:modelValue', $event)"
  >
    <form id="budget-form" class="space-y-4" @submit.prevent="submitForm">
      <p v-if="errorMessage" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ errorMessage }}
      </p>

      <div>
        <label for="budget-name" class="mb-1.5 block text-[13px] font-medium text-foreground">Nom</label>
        <input
            id="budget-name"
            v-model="form.name"
            type="text"
            required
            class="input-base"
            placeholder="Ex. Courses mensuelles"
        >
      </div>

      <div>
        <label for="budget-amount" class="mb-1.5 block text-[13px] font-medium text-foreground">Montant</label>
        <div class="relative">
          <input
              id="budget-amount"
              v-model.number="form.amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              class="input-base pr-9 tabular-nums"
              placeholder="0,00"
          >
          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label for="budget-account" class="mb-1.5 block text-[13px] font-medium text-foreground">Compte</label>
          <Select v-model="form.accountId">
            <SelectTrigger id="budget-account" class="w-full" aria-label="Compte du budget">
              <SelectValue placeholder="Sélectionnez un compte" />
            </SelectTrigger>
            <SelectContent class="bg-popover">
              <SelectItem
                  v-for="account in availableAccounts"
                  :key="account.id"
                  :value="account.id"
                  class="cursor-pointer"
              >
                {{ account.accountName }}
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="availableAccounts.length === 0" class="mt-1 text-xs text-negative">
            Créez d'abord un compte.
          </p>
        </div>

        <div>
          <label for="budget-category" class="mb-1.5 block text-[13px] font-medium text-foreground">Catégorie suivie</label>
          <Select v-model="form.categoryId">
            <SelectTrigger id="budget-category" class="w-full" aria-label="Catégorie du budget">
              <SelectValue placeholder="Sélectionnez une catégorie" />
            </SelectTrigger>
            <SelectContent class="bg-popover">
              <SelectItem
                  v-for="category in expenseCategories"
                  :key="category.id"
                  :value="String(category.id)"
                  class="cursor-pointer"
              >
                {{ category.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <span class="mb-1.5 block text-[13px] font-medium text-foreground">Période</span>
        <div class="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1">
          <button
              type="button"
              class="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.periodType === 'monthly' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="form.periodType = 'monthly'"
          >
            Ce mois-ci
          </button>
          <button
              type="button"
              class="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.periodType === 'yearly' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="form.periodType = 'yearly'"
          >
            Cette année
          </button>
        </div>
      </div>
    </form>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="closeModal">Annuler</button>
      <button type="submit" form="budget-form" class="btn btn-primary" :disabled="isLoading">
        {{ isLoading ? 'Enregistrement…' : (isEditing ? 'Enregistrer' : 'Créer le budget') }}
      </button>
    </template>
  </AppModal>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { endOfMonth, endOfYear, startOfMonth, startOfYear } from 'date-fns'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'

const props = defineProps({
  modelValue: Boolean,
  budget: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'budget-added', 'budget-updated'])

const isLoading = ref(false)
const isLoadingCategories = ref(true)
const errorMessage = ref('')
const allCategories = ref([])
const allAccounts = ref([])

const isEditing = computed(() => Boolean(props.budget))

const form = ref({
  name: '',
  amount: '',
  accountId: '',
  categoryId: '',
  periodType: 'monthly'
})

onMounted(async () => {
  try {
    isLoadingCategories.value = true
    const [categoriesResponse, accountsResponse] = await Promise.all([
      $fetch('/api/categories'),
      $fetch('/api/accounts')
    ])
    allCategories.value = categoriesResponse.categories || categoriesResponse || []
    allAccounts.value = accountsResponse.accounts || []
    if (!form.value.accountId) {
      form.value.accountId = allAccounts.value.find((account) => !account.isArchived)?.id ?? ''
    }
  } catch (error) {
    console.error('Erreur chargement catégories/comptes :', error)
  } finally {
    isLoadingCategories.value = false
  }
})

const availableAccounts = computed(() => allAccounts.value.filter((account) =>
    !account.isArchived || account.id === form.value.accountId
))

const expenseCategories = computed(() => allCategories.value.filter((category) => {
  const type = category.type || category.typeTransaction
  return type === 'depense'
}))

watch(() => props.budget, (budget) => {
  errorMessage.value = ''
  if (budget) {
    const start = new Date(budget.startDate)
    const end = new Date(budget.endDate)
    const diffDays = Math.ceil(Math.abs(end - start) / (1000 * 60 * 60 * 24))
    form.value = {
      name: budget.name,
      amount: Number(budget.amount),
      accountId: budget.accountId || '',
      categoryId: budget.categories?.length ? String(budget.categories[0].id) : '',
      periodType: diffDays > 32 ? 'yearly' : 'monthly'
    }
  } else {
    form.value = {
      name: '',
      amount: '',
      accountId: allAccounts.value.find((account) => !account.isArchived)?.id ?? '',
      categoryId: '',
      periodType: 'monthly'
    }
  }
}, { immediate: true })

async function submitForm() {
  errorMessage.value = ''
  if (!form.value.accountId) {
    errorMessage.value = 'Sélectionnez un compte.'
    return
  }
  if (!form.value.categoryId) {
    errorMessage.value = 'Sélectionnez une catégorie.'
    return
  }

  try {
    isLoading.value = true
    const now = new Date()
    const monthly = form.value.periodType === 'monthly'
    const startDate = monthly ? startOfMonth(now) : startOfYear(now)
    const endDate = monthly ? endOfMonth(now) : endOfYear(now)

    const payload = {
      name: form.value.name,
      amount: Number(form.value.amount),
      accountId: form.value.accountId,
      categoryIds: form.value.categoryId ? [form.value.categoryId] : [],
      startDate,
      endDate
    }

    if (isEditing.value) {
      const response = await $fetch(`/api/budgets/${props.budget.id}`, { method: 'PATCH', body: payload })
      emit('budget-updated', response.budget || response)
    } else {
      const response = await $fetch('/api/budgets', { method: 'POST', body: payload })
      emit('budget-added', response.budget || response)
    }
    closeModal()
  } catch (error) {
    console.error('Erreur budget :', error)
    errorMessage.value = error?.data?.statusMessage || error?.statusMessage || 'Erreur lors de l’enregistrement.'
  } finally {
    isLoading.value = false
  }
}

function closeModal() {
  emit('update:modelValue', false)
}
</script>
