<template>
  <AppModal
      :model-value="modelValue"
      :title="isEditing ? 'Modifier le compte' : 'Nouveau compte'"
      :description="isEditing ? 'Le solde initial ne peut plus être modifié.' : 'Le solde initial est définitif après création.'"
      @update:model-value="$emit('update:modelValue', $event)"
  >
    <form id="account-form" class="space-y-4" @submit.prevent="submitForm">
      <p v-if="errorMessage" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ errorMessage }}
      </p>

      <div>
        <label for="account-name" class="mb-1.5 block text-[13px] font-medium text-foreground">Nom du compte</label>
        <input
            id="account-name"
            v-model="form.accountName"
            type="text"
            required
            maxlength="255"
            class="input-base"
            placeholder="Ex. Compte courant, Livret A, PEA…"
        >
      </div>

      <div>
        <label for="account-type" class="mb-1.5 block text-[13px] font-medium text-foreground">Type de compte</label>
        <Select v-model="form.accountType">
          <SelectTrigger id="account-type" class="w-full" aria-label="Type de compte">
            <SelectValue placeholder="Sélectionnez un type" />
          </SelectTrigger>
          <SelectContent class="bg-popover">
            <SelectItem v-for="type in ACCOUNT_TYPES" :key="type" :value="type" class="cursor-pointer">
              {{ ACCOUNT_TYPE_LABELS[type] }}
            </SelectItem>
          </SelectContent>
        </Select>
        <input
            v-if="form.accountType === 'autre'"
            v-model="form.accountTypeLabel"
            type="text"
            maxlength="255"
            required
            class="input-base mt-2"
            placeholder="Ex. Bourso, Caisse d'épargne…"
            aria-label="Libellé du type de compte"
        >
      </div>

      <div v-if="isSavings">
        <label for="account-rate" class="mb-1.5 block text-[13px] font-medium text-foreground">Taux annuel (optionnel)</label>
        <div class="relative">
          <input
              id="account-rate"
              v-model="form.interestRate"
              type="number"
              min="0"
              max="100"
              step="0.01"
              class="input-base pr-9 text-right tabular-nums"
              placeholder="0,00"
          >
          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
        </div>
        <p class="mt-1 text-xs text-muted-foreground">Sert à estimer les intérêts sur la page Comptes.</p>
      </div>

      <div v-if="!isEditing">
        <label for="opening-balance" class="mb-1.5 block text-[13px] font-medium text-foreground">Solde initial (optionnel)</label>
        <div class="relative">
          <input
              id="opening-balance"
              v-model.number="form.openingBalance"
              type="number"
              step="0.01"
              class="input-base pr-9 tabular-nums"
              placeholder="0,00"
          >
          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
        </div>
      </div>

      <p v-else class="text-sm text-muted-foreground">
        Solde initial : <Amount :value="account?.openingBalance ?? 0" class="font-medium text-foreground" />
        (non modifiable)
      </p>
    </form>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="closeModal">Annuler</button>
      <button type="submit" form="account-form" class="btn btn-primary" :disabled="isLoading">
        {{ isLoading ? 'Enregistrement…' : (isEditing ? 'Enregistrer' : 'Créer le compte') }}
      </button>
    </template>
  </AppModal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Amount from '~/components/Amount.vue'
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, isSavingsAccountType } from '~~/shared/accountTypes'

const props = defineProps({
  modelValue: Boolean,
  account: { type: Object, default: null }
})

const emit = defineEmits(['update:modelValue', 'account-added', 'account-updated'])

const isLoading = ref(false)
const errorMessage = ref('')
const isEditing = computed(() => Boolean(props.account?.id))

const form = ref({
  accountName: '',
  accountType: 'courant',
  accountTypeLabel: '',
  openingBalance: 0,
  interestRate: ''
})

const isSavings = computed(() => isSavingsAccountType(form.value.accountType))

watch(() => props.account, (account) => {
  if (account) {
    form.value = {
      accountName: account.accountName || '',
      accountType: account.accountType || 'courant',
      accountTypeLabel: account.accountTypeLabel || '',
      openingBalance: Number(account.openingBalance ?? 0),
      interestRate: account.interestRate === null || account.interestRate === undefined ? '' : String(account.interestRate)
    }
  } else {
    form.value = { accountName: '', accountType: 'courant', accountTypeLabel: '', openingBalance: 0, interestRate: '' }
  }
  errorMessage.value = ''
}, { immediate: true })

function closeModal() {
  emit('update:modelValue', false)
}

async function submitForm() {
  errorMessage.value = ''

  if (form.value.accountType === 'autre' && !form.value.accountTypeLabel.trim()) {
    errorMessage.value = 'Précisez le libellé du type de compte.'
    return
  }

  const rawRate = typeof form.value.interestRate === 'string' ? form.value.interestRate.trim() : form.value.interestRate
  const interestRate = isSavings.value && rawRate !== '' && rawRate !== null
      ? Number(rawRate)
      : null

  if (isSavings.value && interestRate !== null && (Number.isNaN(interestRate) || interestRate < 0 || interestRate > 100)) {
    errorMessage.value = 'Le taux annuel doit être compris entre 0 et 100 %.'
    return
  }

  isLoading.value = true

  try {
    const body = {
      accountName: form.value.accountName,
      accountType: form.value.accountType,
      accountTypeLabel: form.value.accountType === 'autre' ? form.value.accountTypeLabel : null,
      interestRate
    }

    if (isEditing.value) {
      await $fetch(`/api/accounts/${props.account.id}`, { method: 'PATCH', body })
      emit('account-updated')
    } else {
      await $fetch('/api/accounts', {
        method: 'POST',
        body: { ...body, openingBalance: Number(form.value.openingBalance) || 0 }
      })
      emit('account-added')
    }

    closeModal()
  } catch (error) {
    errorMessage.value = error?.data?.message || 'Erreur lors de l’enregistrement du compte.'
  } finally {
    isLoading.value = false
  }
}
</script>
