<template>
  <AppModal
      :model-value="modelValue"
      :title="isEditing ? 'Modifier la transaction' : 'Nouvelle transaction'"
      :description="isEditing ? 'Ajustez les informations du mouvement.' : 'Enregistrez un revenu ou une dépense.'"
      :tone="form.type === 'transfer' ? 'none' : (form.type === 'income' ? 'positive' : 'negative')"
      @update:model-value="$emit('update:modelValue', $event)"
  >
    <form
        id="transaction-form"
        class="space-y-4"
        @submit.prevent="submitForm(false)"
        @keydown.meta.enter.prevent="submitForm(false)"
        @keydown.ctrl.enter.prevent="submitForm(false)"
    >
      <p v-if="formError" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ formError }}
      </p>

      <div>
        <label for="tx-amount" class="mb-1.5 block text-[13px] font-medium text-foreground">Montant</label>
        <div class="relative">
          <input
              id="tx-amount"
              v-model.number="form.amount"
              data-autofocus
              type="number"
              step="0.01"
              min="0"
              required
              class="input-base h-11 pr-9 text-lg font-semibold tabular-nums"
              placeholder="0,00"
              aria-label="Montant de la transaction"
          >
          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
        </div>
      </div>

      <div>
        <span class="mb-1.5 block text-[13px] font-medium text-foreground">Type</span>
        <div class="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted p-1">
          <button
              type="button"
              class="cursor-pointer rounded-md border px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.type === 'expense' ? 'border-negative/30 bg-negative/10 text-negative' : 'border-transparent text-muted-foreground hover:text-foreground'"
              @click="form.type = 'expense'"
          >
            Dépense
          </button>
          <button
              type="button"
              class="cursor-pointer rounded-md border px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.type === 'income' ? 'border-positive/30 bg-positive/10 text-positive' : 'border-transparent text-muted-foreground hover:text-foreground'"
              @click="form.type = 'income'"
          >
            Revenu
          </button>
          <button
              type="button"
              class="cursor-pointer rounded-md border px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.type === 'transfer' ? 'border-primary/40 bg-primary/10 text-primary-600' : 'border-transparent text-muted-foreground hover:text-foreground'"
              @click="form.type = 'transfer'"
          >
            Virement
          </button>
        </div>
      </div>

      <div>
        <label for="tx-description" class="mb-1.5 block text-[13px] font-medium text-foreground">
          Description <span v-if="isTransfer" class="font-normal text-muted-foreground">(facultatif)</span>
        </label>
        <input
            id="tx-description"
            v-model="form.description"
            type="text"
            :required="!isTransfer"
            class="input-base"
            :placeholder="isTransfer ? 'Ex. Virement épargne' : 'Ex. Courses, salaire, loyer…'"
            aria-label="Description de la transaction"
        >
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label for="tx-account" class="mb-1.5 block text-[13px] font-medium text-foreground">
            {{ isTransfer ? 'Depuis' : 'Compte' }}
          </label>
          <Select v-model="form.accountId">
            <SelectTrigger id="tx-account" class="w-full" aria-label="Compte de la transaction">
              <SelectValue placeholder="Sélectionnez un compte" />
            </SelectTrigger>
            <SelectContent class="bg-popover">
              <SelectItem
                  v-for="account in activeAccounts"
                  :key="account.id"
                  :value="account.id"
                  class="cursor-pointer"
              >
                {{ account.accountName }}
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="activeAccounts.length === 0" class="mt-1 text-xs text-negative">
            Créez d'abord un compte.
          </p>
        </div>

        <div v-if="isTransfer">
          <label for="tx-transfer-account" class="mb-1.5 block text-[13px] font-medium text-foreground">Vers</label>
          <Select v-model="form.toAccountId">
            <SelectTrigger id="tx-transfer-account" class="w-full" aria-label="Compte de destination du virement">
              <SelectValue placeholder="Compte de destination" />
            </SelectTrigger>
            <SelectContent class="bg-popover">
              <SelectItem
                  v-for="account in transferTargets"
                  :key="account.id"
                  :value="account.id"
                  class="cursor-pointer"
              >
                {{ account.accountName }}
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="activeAccounts.length < 2" class="mt-1 text-xs text-warning">
            Un virement nécessite au moins deux comptes.
          </p>
        </div>

        <div v-else>
          <label for="tx-category" class="mb-1.5 block text-[13px] font-medium text-foreground">Catégorie</label>
          <Select v-model="form.categoryId">
            <SelectTrigger id="tx-category" class="w-full" :disabled="isLoadingCategories" aria-label="Catégorie de la transaction">
              <SelectValue placeholder="Sélectionnez une catégorie" />
            </SelectTrigger>
            <SelectContent class="bg-popover">
              <SelectItem
                  v-for="category in filteredCategories"
                  :key="category.id"
                  :value="String(category.id)"
                  class="cursor-pointer"
              >
                {{ category.name }}
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="filteredCategories.length === 0 && !isLoadingCategories" class="mt-1 text-xs text-warning">
            Aucune catégorie pour ce type.
          </p>
        </div>
      </div>

      <div>
        <label for="tx-date" class="mb-1.5 block text-[13px] font-medium text-foreground">Date</label>
        <input
            id="tx-date"
            v-model="form.date"
            type="date"
            required
            class="input-base"
            aria-label="Date de la transaction"
        >
        <div class="mt-2 flex gap-1.5">
          <button
              v-for="quick in quickDates"
              :key="quick.label"
              type="button"
              class="cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors"
              :class="form.date === quick.value
                ? 'border-primary/40 bg-primary/10 text-primary-600'
                : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'"
              @click="form.date = quick.value"
          >
            {{ quick.label }}
          </button>
        </div>
      </div>

      <p
          v-if="accountChanged"
          class="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning"
      >
        Cette transaction va quitter le compte « {{ originalAccountName || 'd’origine' }} ».
        Elle ne comptera plus dans les budgets de ce compte.
      </p>
    </form>

    <template #footer>
      <button
          v-if="!isEditing"
          type="button"
          class="btn btn-ghost mr-auto text-[13px]"
          :disabled="isLoading"
          @click="submitForm(true)"
      >
        Enregistrer et nouveau
      </button>
      <button type="button" class="btn btn-ghost" @click="closeModal">Annuler</button>
      <button type="submit" form="transaction-form" class="btn btn-primary" :disabled="isLoading">
        {{ isLoading ? 'Enregistrement…' : (isEditing ? 'Enregistrer' : 'Ajouter') }}
      </button>
    </template>
  </AppModal>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { useToast } from '~/composables/useToast'

const props = defineProps({
  modelValue: Boolean,
  transaction: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'transaction-added', 'transaction-updated'])

const { show } = useToast()

const isLoading = ref(false)
const isLoadingCategories = ref(true)
const formError = ref('')
const allCategories = ref([])
const allAccounts = ref([])

const isEditing = computed(() => Boolean(props.transaction))
const today = () => toDateInput(new Date())
const yesterday = () => {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  return toDateInput(date)
}

function toDateInput(value) {
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

const form = ref({
  description: '',
  amount: '',
  type: 'expense',
  accountId: null,
  toAccountId: null,
  categoryId: null,
  date: today(),
})

const quickDates = computed(() => [
  { label: 'Aujourd’hui', value: today() },
  { label: 'Hier', value: yesterday() },
])

onMounted(async () => {
  try {
    isLoadingCategories.value = true
    const [categoriesResponse, accountsResponse] = await Promise.all([
      $fetch('/api/categories'),
      $fetch('/api/accounts')
    ])
    allCategories.value = categoriesResponse.categories || []
    allAccounts.value = accountsResponse.accounts || []
    if (!isEditing.value) {
      applySavedDefaults()
    } else if (!form.value.accountId) {
      form.value.accountId = allAccounts.value.find((account) => !account.isArchived)?.id ?? null
    }
  } catch (error) {
    console.error('Erreur chargement catégories/comptes :', error)
  } finally {
    isLoadingCategories.value = false
  }
})

const activeAccounts = computed(() => allAccounts.value.filter((account) => !account.isArchived))

const isTransfer = computed(() => form.value.type === 'transfer')

const transferTargets = computed(() => activeAccounts.value.filter((account) => account.id !== form.value.accountId))

const originalAccountName = computed(() => {
  const originalAccountId = props.transaction?.accountId
  if (!originalAccountId) return ''
  return allAccounts.value.find((account) => account.id === originalAccountId)?.accountName || ''
})

const accountChanged = computed(() => Boolean(
    isEditing.value
    && props.transaction?.accountId
    && form.value.accountId
    && form.value.accountId !== props.transaction.accountId
))

const filteredCategories = computed(() => {
  const wantedType = form.value.type === 'income' ? 'revenu' : 'depense'
  return allCategories.value.filter((category) => category.typeTransaction === wantedType)
})

function savedCategoryKey(type = form.value.type) {
  return type === 'income' ? 'airgap:last-category-income' : 'airgap:last-category-expense'
}

function applySavedDefaults() {
  if (isEditing.value || typeof window === 'undefined') return

  const savedAccount = localStorage.getItem('airgap:last-account')
  if (activeAccounts.value.some((account) => account.id === savedAccount)) {
    form.value.accountId = savedAccount
  } else if (!form.value.accountId) {
    form.value.accountId = activeAccounts.value[0]?.id ?? null
  }

  if (!form.value.categoryId) {
    const savedCategory = localStorage.getItem(savedCategoryKey())
    if (filteredCategories.value.some((category) => String(category.id) === savedCategory)) {
      form.value.categoryId = savedCategory
    }
  }
}

function resetForm() {
  form.value = {
    description: '',
    amount: '',
    type: 'expense',
    accountId: null,
    toAccountId: null,
    categoryId: null,
    date: today(),
  }
  applySavedDefaults()
}

watch(() => form.value.type, (newType, oldType) => {
  if (newType === 'transfer') {
    form.value.categoryId = null
    if (!form.value.toAccountId || form.value.toAccountId === form.value.accountId) {
      form.value.toAccountId = activeAccounts.value.find((account) => account.id !== form.value.accountId)?.id ?? null
    }
    return
  }

  if (oldType === 'transfer') {
    form.value.toAccountId = null
  }

  if (oldType && oldType !== newType) {
    const savedCategory = localStorage.getItem(savedCategoryKey(newType))
    form.value.categoryId = filteredCategories.value.some((category) => String(category.id) === savedCategory)
        ? savedCategory
        : null
  }
})

watch(() => form.value.accountId, (accountId) => {
  if (!isTransfer.value) return
  if (form.value.toAccountId && form.value.toAccountId !== accountId) return
  form.value.toAccountId = activeAccounts.value.find((account) => account.id !== accountId)?.id ?? null
})

watch(() => props.modelValue, (open) => {
  if (open && !props.transaction) {
    resetForm()
  }
})

watch(() => props.transaction, (transaction) => {
  formError.value = ''
  if (transaction) {
    form.value = {
      description: transaction.description || '',
      amount: transaction.amount ?? '',
      type: transaction.typeTransaction === 'revenu'
          ? 'income'
          : transaction.typeTransaction === 'transfert' ? 'transfer' : 'expense',
      accountId: transaction.accountId || null,
      toAccountId: transaction.transferAccountId || null,
      categoryId: transaction.categoryId != null ? String(transaction.categoryId) : null,
      date: transaction.date
          ? toDateInput(transaction.date)
          : today(),
    }
  } else {
    resetForm()
  }
}, { immediate: true })

async function submitForm(keepOpen = false) {
  formError.value = ''

  if (!form.value.date) {
    formError.value = 'Sélectionnez une date.'
    return
  }
  if (!form.value.accountId) {
    formError.value = 'Sélectionnez un compte.'
    return
  }
  if (isTransfer.value) {
    if (!form.value.toAccountId) {
      formError.value = 'Sélectionnez le compte de destination.'
      return
    }
    if (form.value.toAccountId === form.value.accountId) {
      formError.value = 'Choisissez deux comptes différents.'
      return
    }
  } else if (!form.value.categoryId) {
    formError.value = 'Sélectionnez une catégorie.'
    return
  }
  if (!form.value.amount || Number(form.value.amount) <= 0) {
    formError.value = 'Saisissez un montant supérieur à zéro.'
    return
  }

  try {
    isLoading.value = true

    if (isTransfer.value) {
      const response = await $fetch('/api/transactions/transfers', {
        method: 'POST',
        body: {
          amount: Number(form.value.amount),
          date: form.value.date,
          fromAccountId: form.value.accountId,
          toAccountId: form.value.toAccountId,
          description: form.value.description || null,
        },
      })

      localStorage.setItem('airgap:last-account', form.value.accountId)

      emit('transaction-added', { transaction: response?.transfer?.outgoing ?? null, keepOpen })
      show('Virement enregistré.', { tone: 'positive' })

      if (keepOpen) {
        const accountId = form.value.accountId
        form.value = {
          description: '',
          amount: '',
          type: 'transfer',
          accountId,
          toAccountId: null,
          categoryId: null,
          date: today(),
        }
        await nextTick()
        document.getElementById('tx-amount')?.focus()
      } else {
        closeModal()
      }
      return
    }

    const payload = {
      description: form.value.description,
      amount: Number(form.value.amount),
      date: form.value.date,
      typeTransaction: form.value.type === 'income' ? 'revenu' : 'depense',
      categoryId: form.value.categoryId,
      accountId: form.value.accountId,
    }

    localStorage.setItem('airgap:last-account', form.value.accountId)
    localStorage.setItem(savedCategoryKey(), form.value.categoryId)

    if (isEditing.value) {
      const response = await $fetch(`/api/transactions/${props.transaction.id}`, {
        method: 'PATCH',
        body: payload
      })
      emit('transaction-updated', { transaction: response.transaction || response, keepOpen: false })
      show('Transaction mise à jour.', { tone: 'positive' })
      closeModal()
    } else {
      const response = await $fetch('/api/transactions', {
        method: 'POST',
        body: payload
      })
      emit('transaction-added', { transaction: response.transaction || response, keepOpen })
      show('Transaction ajoutée.', { tone: 'positive' })

      if (keepOpen) {
        const type = form.value.type
        const accountId = form.value.accountId
        const categoryId = form.value.categoryId
        form.value = {
          description: '',
          amount: '',
          type,
          accountId,
          categoryId,
          date: today(),
        }
        await nextTick()
        document.getElementById('tx-amount')?.focus()
      } else {
        closeModal()
      }
    }
  } catch (error) {
    console.error('Erreur transaction :', error)
    formError.value = error?.data?.statusMessage || error?.statusMessage || 'Erreur lors de l’enregistrement.'
  } finally {
    isLoading.value = false
  }
}

function closeModal() {
  emit('update:modelValue', false)
}
</script>
