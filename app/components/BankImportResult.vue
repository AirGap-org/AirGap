<template>
  <div class="space-y-4">
    <div
        class="flex items-start gap-3 rounded-lg border p-3"
        :class="result.status === 'success'
          ? 'border-positive/30 bg-positive/5'
          : result.status === 'partial'
            ? 'border-amber-400/40 bg-amber-400/5'
            : 'border-negative/30 bg-negative/5'"
    >
      <CheckCircle2 v-if="result.status === 'success'" class="mt-0.5 h-5 w-5 shrink-0 text-positive" aria-hidden="true" />
      <AlertTriangle v-else-if="result.status === 'partial'" class="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
      <XCircle v-else class="mt-0.5 h-5 w-5 shrink-0 text-negative" aria-hidden="true" />
      <div class="min-w-0">
        <p class="font-medium text-foreground">{{ getBankImportStatusLabel(result.status) }}</p>
        <p class="mt-0.5 text-[13px] text-muted-foreground">
          {{ result.accountsSynced }} compte{{ result.accountsSynced > 1 ? 's' : '' }} synchronisé{{ result.accountsSynced > 1 ? 's' : '' }}
          · {{ result.transactionsImported }} transaction{{ result.transactionsImported > 1 ? 's' : '' }} importée{{ result.transactionsImported > 1 ? 's' : '' }}.
        </p>
        <p v-if="result.status === 'failed'" class="mt-1 text-[13px] text-muted-foreground">
          Aucun compte n’a pu être importé. Vos transactions existantes ne sont pas modifiées.
        </p>
      </div>
    </div>

    <ul v-if="failedAccounts.length > 0" class="space-y-1.5">
      <li
          v-for="account in failedAccounts"
          :key="account.bankAccountId"
          class="rounded-lg border border-negative/20 bg-negative/5 px-3 py-2 text-[13px]"
      >
        <span class="font-medium text-foreground">Ce compte n’a pas pu être importé.</span>
        <span v-if="account.errorCode" class="block text-muted-foreground">{{ getBankWarningMessage(account.errorCode) }}</span>
      </li>
    </ul>

    <ul v-if="warnings.length > 0" class="space-y-1.5">
      <li
          v-for="warning in warnings"
          :key="warning"
          class="flex items-start gap-2 text-[13px] text-muted-foreground"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        {{ getBankWarningMessage(warning) }}
      </li>
    </ul>

    <div class="flex flex-wrap items-center gap-2">
      <button
          v-if="rollbackAvailable"
          type="button"
          class="btn btn-outline px-3 text-[13px] text-negative"
          :disabled="rollingBack"
          @click="emit('rollback')"
      >
        <Loader2 v-if="rollingBack" class="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <Undo2 v-else class="h-4 w-4" aria-hidden="true" />
        {{ rollingBack ? 'Annulation…' : 'Annuler le lot' }}
      </button>
      <NuxtLink to="/transactions" class="btn btn-primary px-3 text-[13px]">
        Voir mes transactions
        <ArrowRight class="h-4 w-4" aria-hidden="true" />
      </NuxtLink>
      <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="emit('add-bank')">
        <Plus class="h-4 w-4" aria-hidden="true" />
        Ajouter une banque
      </button>
    </div>

    <p class="text-xs text-muted-foreground">
      L’import est réversible : « Annuler le lot » supprime uniquement les transactions ajoutées par cette
      synchronisation.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  Undo2,
  XCircle
} from 'lucide-vue-next'
import {
  getBankImportStatusLabel,
  getBankWarningMessage,
  isBankImportRollbackAvailable,
  type BankSyncResultLike
} from '~/lib/bankMapping'

export type BankSyncAccountResult = {
  bankAccountId: string
  airgapAccountId: string | null
  status: 'success' | 'failed' | 'skipped'
  transactionsSeen: number
  transactionsImported: number
  balance: number | null
  errorCode: string | null
  warnings: string[]
}

export type BankSyncResult = BankSyncResultLike & {
  accounts: BankSyncAccountResult[]
  accountsSynced: number
  errorCode: string | null
}

const props = defineProps<{
  result: BankSyncResult
  rollingBack?: boolean
}>()

const emit = defineEmits<{
  rollback: []
  'add-bank': []
}>()

const failedAccounts = computed(() => props.result.accounts.filter((account) => account.status === 'failed'))
const warnings = computed(() => [...new Set(
    props.result.accounts.flatMap((account) => account.warnings)
)])
const rollbackAvailable = computed(() => isBankImportRollbackAvailable(props.result))
</script>
