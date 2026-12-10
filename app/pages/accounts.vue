<template>
  <div>
    <PageHeader title="Comptes" description="Tous vos soldes au même endroit.">
      <template #actions>
        <button type="button" class="btn btn-primary h-9" @click="openCreate">
          <Plus class="h-4 w-4" aria-hidden="true" />
          Ajouter un compte
        </button>
      </template>
    </PageHeader>

    <section class="card mb-4 flex flex-col gap-4 p-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="stat-label">Patrimoine total</p>
        <Amount :value="totalBalance" class="mt-1 block text-3xl font-semibold tracking-tight text-foreground" />
      </div>
      <p class="text-sm text-muted-foreground">
        {{ activeAccounts.length }} compte{{ activeAccounts.length > 1 ? 's' : '' }} actif{{ activeAccounts.length > 1 ? 's' : '' }}
      </p>
    </section>

    <BankConnectionCard variant="compact" class="mb-4" />

    <div v-if="pending" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <div v-for="i in 3" :key="i" class="card h-36 animate-pulse" />
    </div>

    <EmptyState
        v-else-if="!accounts.length"
        :icon="Wallet"
        title="Aucun compte"
        description="Créez votre premier compte pour commencer à suivre vos finances."
    >
      <button type="button" class="btn btn-primary mt-1" @click="openCreate">
        <Plus class="h-4 w-4" aria-hidden="true" />
        Créer un compte
      </button>
    </EmptyState>

    <template v-else>
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <article
            v-for="account in activeAccounts"
            :key="account.id"
            class="card flex flex-col p-5 transition-colors hover:border-primary-400/60"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-foreground">{{ account.accountName }}</p>
              <p class="truncate text-xs text-muted-foreground">{{ getAccountTypeLabel(account.accountType, account.accountTypeLabel) }}</p>
            </div>
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Wallet class="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <Amount :value="account.currentBalance" class="mt-4 block text-2xl font-semibold text-foreground" />
          <p class="mt-0.5 text-xs text-muted-foreground">
            Solde initial <Amount :value="account.openingBalance" />
            <template v-if="account.interestRate !== null && account.interestRate !== undefined">
              · Taux {{ formatRate(account.interestRate, { maximumFractionDigits: 2 }) }}
            </template>
          </p>

          <div class="mt-4 flex flex-wrap gap-1.5">
            <button type="button" class="btn btn-outline h-8 px-2 text-[13px]" @click="openEdit(account)">Modifier</button>
            <button type="button" class="btn btn-ghost h-8 px-2 text-[13px]" @click="toggleArchive(account)">Archiver</button>
            <button type="button" class="btn btn-ghost h-8 px-2 text-[13px] text-negative hover:bg-destructive/10" @click="remove(account)">Supprimer</button>
          </div>
        </article>
      </div>

      <SavingsSection :accounts="activeAccounts" @updated="refresh" />

      <details v-if="archivedAccounts.length" class="mt-6">
        <summary class="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
          Comptes archivés ({{ archivedAccounts.length }})
        </summary>
        <div class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <article v-for="account in archivedAccounts" :key="account.id" class="card p-5 opacity-70">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-foreground">{{ account.accountName }}</p>
                <p class="truncate text-xs text-muted-foreground">{{ getAccountTypeLabel(account.accountType, account.accountTypeLabel) }}</p>
              </div>
              <Badge class="shrink-0">Archivé</Badge>
            </div>
            <Amount :value="account.currentBalance" class="mt-3 block text-xl font-semibold text-foreground" />
            <div class="mt-3 flex gap-1.5">
              <button type="button" class="btn btn-outline h-8 px-2 text-[13px]" @click="toggleArchive(account)">Désarchiver</button>
              <button type="button" class="btn btn-ghost h-8 px-2 text-[13px] text-negative hover:bg-destructive/10" @click="remove(account)">Supprimer</button>
            </div>
          </article>
        </div>
      </details>
    </template>

    <AccountModal
        v-model="showModal"
        :account="selectedAccount"
        @account-added="onSaved"
        @account-updated="onSaved"
    />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Plus, Wallet } from 'lucide-vue-next'
import Amount from '~/components/Amount.vue'
import Badge from '~/components/Badge.vue'
import SavingsSection from '~/components/SavingsSection.vue'
import { formatRate } from '~/lib/format'
import { getAccountTypeLabel } from '~~/shared/accountTypes'
import { useToast } from '~/composables/useToast'
import { useConfirm } from '~/composables/useConfirm'
import BankConnectionCard from "../components/BankConnectionCard.vue";

useHead({ title: 'AirGap | Comptes' })
definePageMeta({ middleware: ['authenticated'] })

const { show } = useToast()
const { confirm } = useConfirm()
const showModal = ref(false)
const selectedAccount = ref(null)

const { accounts, pending, refresh } = await useAccounts()
const activeAccounts = computed(() => accounts.value.filter((account) => !account.isArchived))
const archivedAccounts = computed(() => accounts.value.filter((account) => account.isArchived))
const totalBalance = computed(() => activeAccounts.value.reduce((sum, account) => sum + Number(account.currentBalance || 0), 0))

function openCreate() {
  selectedAccount.value = null
  showModal.value = true
}

function openEdit(account) {
  selectedAccount.value = { ...account }
  showModal.value = true
}

async function onSaved() {
  showModal.value = false
  await refresh()
  notify('Compte enregistré.', 'positive')
}

async function toggleArchive(account) {
  try {
    await $fetch(`/api/accounts/${account.id}`, {
      method: 'PATCH',
      body: { isArchived: !account.isArchived }
    })
    await refresh()
  } catch (error) {
    notify(error?.data?.message || 'Impossible de modifier l’archivage.', 'negative')
  }
}

async function remove(account) {
  const accepted = await confirm({
    title: 'Supprimer le compte',
    description: `« ${account.accountName} » sera définitivement supprimé.`,
    confirmLabel: 'Supprimer',
    tone: 'danger',
  })
  if (!accepted) return

  try {
    await $fetch(`/api/accounts/${account.id}`, { method: 'DELETE' })
    await refresh()
    notify('Compte supprimé.', 'positive')
  } catch (error) {
    notify(error?.data?.message || 'Impossible de supprimer ce compte.', 'negative')
  }
}

function notify(message, tone = 'default') {
  show(message, { tone })
}
</script>
