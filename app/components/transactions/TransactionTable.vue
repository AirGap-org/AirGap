<template>
  <div class="bg-white dark:bg-neutral-800 shadow-sm rounded-lg border border-neutral-200 dark:border-neutral-700">
    <div v-if="loading" class="flex justify-center py-8">
      <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary-600"/>
    </div>

    <div v-else-if="transactions.length === 0" class="py-8 text-center text-neutral-500">
      <p>Aucune transaction enregistrée.</p>
    </div>

    <div v-else>
      <Table class="w-full table-fixed" aria-label="Liste des transactions">
        <TableHeader>
          <TableRow class="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-750">
            <TableHead class="w-28 sm:w-32 text-left py-3 px-3 sm:px-4 text-neutral-700 dark:text-neutral-300 text-xs uppercase tracking-wider font-semibold">Date</TableHead>
            <TableHead class="text-left py-3 px-3 sm:px-4 text-neutral-700 dark:text-neutral-300 text-xs uppercase tracking-wider font-semibold">Description</TableHead>
            <TableHead class="hidden sm:table-cell w-40 text-left py-3 px-3 sm:px-4 text-neutral-700 dark:text-neutral-300 text-xs uppercase tracking-wider font-semibold">Compte</TableHead>
            <TableHead class="w-32 text-right py-3 px-3 sm:px-4 text-neutral-700 dark:text-neutral-300 text-xs uppercase tracking-wider font-semibold">Montant</TableHead>
            <TableHead class="w-12 sm:w-16 text-right py-3 px-2 text-neutral-700 dark:text-neutral-300 text-xs uppercase tracking-wider font-semibold">
              <span class="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody class="divide-y divide-neutral-200 dark:divide-neutral-800">
          <TableRow
              v-for="transaction in transactions"
              :key="transaction.id"
              class="hover:bg-neutral-50 dark:hover:bg-neutral-700/50 transition-colors"
          >
            <TableCell class="py-3 px-3 sm:px-4 text-sm text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
              {{ formatDate(transaction.date) }}
            </TableCell>
            <TableCell class="py-3 px-3 sm:px-4 text-sm text-neutral-800 dark:text-neutral-200">
              <div class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span class="block truncate">{{ transaction.description }}</span>
                <div class="flex min-w-0 items-center gap-2">
                  <span v-if="transaction.category" class="w-fit max-w-full shrink-0 truncate text-xs px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-600 sm:max-w-[12rem]">
                    {{ transaction.category }}
                  </span>
                  <span class="truncate text-xs text-neutral-500 dark:text-neutral-400 sm:hidden">
                    {{ transaction.accountName || '—' }}
                  </span>
                </div>
              </div>
            </TableCell>
            <TableCell class="hidden sm:table-cell py-3 px-3 sm:px-4 text-sm text-neutral-600 dark:text-neutral-400">
              <span class="block truncate">{{ transaction.accountName || '—' }}</span>
            </TableCell>
            <TableCell
                class="py-3 px-3 sm:px-4 text-sm text-right font-medium whitespace-nowrap"
                :class="getTransactionClass(transaction)"
            >
              {{ getTransactionSign(transaction) }} {{ formatCurrency(transaction.amount) }}
            </TableCell>
            <TableCell class="py-3 px-2 text-right whitespace-nowrap">
              <DropdownMenuRoot>
                <DropdownMenuTrigger as-child>
                  <Button
                      class="cursor-pointer rounded p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-primary-550 dark:hover:bg-neutral-700"
                      :aria-label="`Actions pour ${transaction.description}`"
                  >
                    <EllipsisVertical class="h-4 w-4"/>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuContent
                      align="end"
                      :side-offset="6"
                      class="z-50 min-w-[9rem] overflow-hidden rounded-md border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
                  >
                    <DropdownMenuItem
                        class="flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-neutral-700 outline-none transition-colors data-[highlighted]:bg-neutral-100 dark:text-neutral-200 dark:data-[highlighted]:bg-neutral-700"
                        @select="$emit('edit', transaction)"
                    >
                      <SquarePen class="h-4 w-4"/>
                      Modifier
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        class="flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-red-600 outline-none transition-colors data-[highlighted]:bg-red-50 dark:text-red-400 dark:data-[highlighted]:bg-neutral-700"
                        @select="$emit('delete', transaction)"
                    >
                      <TrashIcon class="h-4 w-4"/>
                      Supprimer
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        class="flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-neutral-700 outline-none transition-colors data-[highlighted]:bg-neutral-100 dark:text-neutral-200 dark:data-[highlighted]:bg-neutral-700"
                        @select="$emit('magic', transaction)"
                    >
                      <Sparkles class="h-4 w-4"/>
                      Catégoriser
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenuPortal>
              </DropdownMenuRoot>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  </div>
</template>

<script setup>
import { EllipsisVertical, SquarePen, TrashIcon, Sparkles } from 'lucide-vue-next'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'

defineProps({
  loading: Boolean,
  transactions: {
    type: Array,
    default: () => []
  }
})

defineEmits(['edit', 'delete', 'magic'])

const isIncome = (transaction) => transaction.typeTransaction === 'revenu'
const getTransactionClass = (transaction) => isIncome(transaction) ? 'text-primary-550' : 'text-red-500'
const getTransactionSign = (transaction) => isIncome(transaction) ? '+' : '-'

const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 18
}).format(amount)

const formatDate = (dateString) => {
  if (!dateString) return ''
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(new Date(dateString))
}
</script>
