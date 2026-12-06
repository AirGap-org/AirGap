<template>
  <section v-if="savingsAccounts.length" class="mt-6">
    <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="section-title">Épargne</h2>
        <p class="mt-0.5 text-xs text-muted-foreground">
          Taux annuel saisi manuellement, versements et retraits de vos comptes d’épargne.
        </p>
      </div>

      <div class="flex flex-wrap items-end gap-2">
        <div>
          <label for="savings-account" class="mb-1 block text-[13px] font-medium text-foreground">Compte</label>
          <select
              id="savings-account"
              v-model="selectedId"
              class="input-base h-9 w-48"
              aria-label="Compte d’épargne"
          >
            <option v-for="account in savingsAccounts" :key="account.id" :value="account.id">
              {{ account.accountName }}
            </option>
          </select>
        </div>

        <div>
          <label for="savings-rate" class="mb-1 block text-[13px] font-medium text-foreground">Taux annuel</label>
          <div class="relative">
            <input
                id="savings-rate"
                v-model.number="rate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                class="input-base h-9 w-28 pr-7 text-right tabular-nums"
                aria-label="Taux annuel du compte d’épargne en pourcentage"
            >
            <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
          </div>
        </div>

        <button
            type="button"
            class="btn btn-outline h-9"
            :disabled="!rateDirty || saving"
            @click="saveRate"
        >
          {{ saving ? 'Enregistrement…' : 'Enregistrer le taux' }}
        </button>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <div class="card p-4">
        <p class="stat-label">Solde du compte</p>
        <Amount :value="accountBalance" class="mt-1 block text-xl font-semibold text-foreground" />
      </div>
      <div class="card p-4">
        <p class="stat-label">Taux retenu</p>
        <p class="mt-1 text-xl font-semibold tabular-nums text-foreground">{{ formatRate(activeRate, { maximumFractionDigits: 2 }) }}</p>
      </div>
      <div class="card p-4">
        <p class="stat-label">Intérêts estimés sur 12 mois</p>
        <Amount :value="annualInterest" class="mt-1 block text-xl font-semibold text-positive" />
      </div>
    </div>

    <div class="mt-3 grid gap-3 lg:grid-cols-2">
      <div class="card p-5">
        <InterestProjection :data="interestSeries" :balance="accountBalance" :rate="activeRate" />
      </div>
      <div class="card p-5">
        <SavingsFlows :data="flowSeries" />
        <p class="mt-2 text-xs text-muted-foreground">
          Un versement est un virement entrant sur ce compte, un retrait un virement sortant. Année {{ year }}.
        </p>
      </div>
    </div>

    <div class="card mt-3 p-5">
      <BalanceTrend :data="evolutionPoints" />
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Amount from '~/components/Amount.vue'
import BalanceTrend from '~/components/charts/BalanceTrend.vue'
import InterestProjection from '~/components/charts/InterestProjection.vue'
import SavingsFlows from '~/components/charts/SavingsFlows.vue'
import { useToast } from '~/composables/useToast'
import { formatRate } from '~/lib/format'
import {
  buildInterestProjection,
  buildMonthlyFlows,
  buildSavingsEvolution,
  estimateAnnualInterest,
} from '~/lib/savings'
import { isSavingsAccountType } from '~~/shared/accountTypes'

const props = defineProps({
  accounts: { type: Array, default: () => [] },
})

const emit = defineEmits(['updated'])

const { show } = useToast()
const requestFetch = useRequestFetch()
const year = new Date().getFullYear()

const savingsAccounts = computed(() => props.accounts.filter(
    (account) => !account.isArchived && isSavingsAccountType(account.accountType)
))

const selectedId = ref(savingsAccounts.value[0]?.id ?? null)
const selectedAccount = computed(() => savingsAccounts.value.find((account) => account.id === selectedId.value) ?? null)

const rate = ref(Number(selectedAccount.value?.interestRate ?? 0))
const saving = ref(false)

watch(savingsAccounts, (accounts) => {
  if (!accounts.some((account) => account.id === selectedId.value)) {
    selectedId.value = accounts[0]?.id ?? null
  }
})

watch(selectedAccount, (account) => {
  rate.value = Number(account?.interestRate ?? 0)
})

const { data: transactionsData, refresh: refreshTransactions } = await useAsyncData(
    'savings-transactions',
    () => {
      if (!selectedId.value) return Promise.resolve({ transactions: [] })
      return requestFetch('/api/transactions', { query: { accountId: selectedId.value } })
    },
    { watch: [selectedId] },
)

const movements = computed(() => transactionsData.value?.transactions ?? [])
const accountBalance = computed(() => Number(selectedAccount.value?.currentBalance ?? 0))
const activeRate = computed(() => Number(rate.value) || 0)
const rateDirty = computed(() => Boolean(selectedAccount.value) && Number(selectedAccount.value?.interestRate ?? 0) !== activeRate.value)

const interestSeries = computed(() => buildInterestProjection(accountBalance.value, activeRate.value))
const annualInterest = computed(() => estimateAnnualInterest(accountBalance.value, activeRate.value))
const flowSeries = computed(() => buildMonthlyFlows(movements.value, year))
const evolutionPoints = computed(() => buildSavingsEvolution(movements.value, accountBalance.value, year))

async function saveRate() {
  if (!selectedAccount.value) return

  try {
    saving.value = true
    await $fetch(`/api/accounts/${selectedAccount.value.id}`, {
      method: 'PATCH',
      body: { interestRate: activeRate.value },
    })
    await refreshTransactions()
    emit('updated')
    show('Taux annuel enregistré.', { tone: 'positive' })
  } catch (error) {
    show(error?.data?.message || 'Impossible d’enregistrer le taux.', { tone: 'negative' })
  } finally {
    saving.value = false
  }
}
</script>
