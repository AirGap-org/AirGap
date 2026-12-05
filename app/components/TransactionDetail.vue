<template>
  <div v-if="!transaction" class="flex h-full items-center justify-center">
    <EmptyState
        :icon="MousePointerClick"
        title="Sélectionnez une transaction"
        description="Le détail et l'édition apparaissent ici."
    />
  </div>

  <div v-else class="flex h-full flex-col">
    <div class="border-b border-border px-5 py-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-2xl font-semibold tabular-nums" :class="isIncome ? 'text-positive' : 'text-negative'">
            {{ isIncome ? '+' : '-' }} {{ formatCurrency(transaction.amount) }}
          </p>
          <p class="mt-1 text-sm text-muted-foreground">
            {{ formatDate(transaction.date) }} · {{ transaction.accountName || 'Compte inconnu' }}
          </p>
        </div>
        <span class="badge shrink-0" :class="isIncome ? 'border-positive/30 text-positive' : 'border-negative/30 text-negative'">
          {{ isIncome ? 'Revenu' : 'Dépense' }}
        </span>
      </div>
    </div>

    <form class="flex-1 space-y-4 overflow-y-auto px-5 py-4" @submit.prevent="submit">
      <div>
        <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="detail-description">Description</label>
        <input id="detail-description" v-model="form.description" type="text" required class="input-base">
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="detail-amount">Montant</label>
          <div class="relative">
            <input id="detail-amount" v-model.number="form.amount" type="number" step="0.01" min="0" required class="input-base pr-9 tabular-nums">
            <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
          </div>
        </div>
        <div>
          <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="detail-date">Date</label>
          <input id="detail-date" v-model="form.date" type="date" required class="input-base">
        </div>
      </div>

      <div>
        <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="detail-account">Compte</label>
        <Select v-model="form.accountId">
          <SelectTrigger id="detail-account" class="w-full" aria-label="Compte">
            <SelectValue placeholder="Compte" />
          </SelectTrigger>
          <SelectContent class="bg-popover">
            <SelectItem v-for="account in activeAccounts" :key="account.id" :value="account.id" class="cursor-pointer">
              {{ account.accountName }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <label class="mb-1.5 block text-[13px] font-medium text-foreground" for="detail-category">Catégorie</label>
        <Select v-model="form.categoryId">
          <SelectTrigger id="detail-category" class="w-full" aria-label="Catégorie">
            <SelectValue placeholder="Catégorie" />
          </SelectTrigger>
          <SelectContent class="bg-popover">
            <SelectItem v-for="category in filteredCategories" :key="category.id" :value="String(category.id)" class="cursor-pointer">
              {{ category.name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <p v-if="error" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ error }}
      </p>

      <button type="submit" class="btn btn-primary w-full" :disabled="saving">
        {{ saving ? 'Enregistrement…' : 'Enregistrer les modifications' }}
      </button>
    </form>

    <div class="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
      <button type="button" class="btn btn-ghost text-[13px]" @click="$emit('magic', transaction)">
        <Sparkles class="h-4 w-4" />
        Catégoriser (IA)
      </button>
      <button type="button" class="btn btn-ghost text-[13px] text-negative hover:bg-destructive/10" @click="$emit('delete', transaction)">
        <Trash2 class="h-4 w-4" />
        Supprimer
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { MousePointerClick, Sparkles, Trash2 } from 'lucide-vue-next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'

const props = defineProps({
  transaction: { type: Object, default: null },
  categories: { type: Array, default: () => [] },
  accounts: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
})

const emit = defineEmits(['save', 'delete', 'magic'])

const error = ref('')
const form = ref({ description: '', amount: 0, date: '', accountId: '', categoryId: '' })

const isIncome = computed(() => props.transaction?.typeTransaction === 'revenu')
const activeAccounts = computed(() => props.accounts.filter((account) => !account.isArchived))

const filteredCategories = computed(() => {
  const wantedType = isIncome.value ? 'revenu' : 'depense'
  return props.categories.filter((category) => category.typeTransaction === wantedType)
})

watch(() => props.transaction, (transaction) => {
  error.value = ''
  if (!transaction) return
  form.value = {
    description: transaction.description || '',
    amount: Number(transaction.amount) || 0,
    date: transaction.date ? toDateInput(transaction.date) : '',
    accountId: transaction.accountId || '',
    categoryId: transaction.categoryId != null ? String(transaction.categoryId) : '',
  }
}, { immediate: true })

function submit() {
  if (!form.value.description.trim()) {
    error.value = 'La description est requise.'
    return
  }
  if (!form.value.amount || Number(form.value.amount) <= 0) {
    error.value = 'Le montant doit être supérieur à zéro.'
    return
  }
  emit('save', {
    description: form.value.description,
    amount: Number(form.value.amount),
    date: form.value.date,
    accountId: form.value.accountId,
    categoryId: form.value.categoryId,
    typeTransaction: isIncome.value ? 'revenu' : 'depense',
  })
}

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0)
const formatDate = (value) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(value))

function toDateInput(value) {
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}
</script>
