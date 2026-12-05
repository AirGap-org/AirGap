<template>
  <div class="overflow-hidden rounded-xl border border-border bg-card">
    <div v-if="loading" class="divide-y divide-border">
      <div v-for="i in 6" :key="i" class="flex items-center gap-4 px-4 py-4">
        <div class="h-4 w-20 animate-pulse rounded bg-muted" />
        <div class="h-4 flex-1 animate-pulse rounded bg-muted" />
        <div class="h-4 w-24 animate-pulse rounded bg-muted" />
      </div>
    </div>

    <div v-else-if="transactions.length === 0" class="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <ReceiptText class="h-8 w-8 text-muted-foreground" />
      <p class="text-sm font-medium text-foreground">Aucune transaction</p>
      <p class="text-sm text-muted-foreground">Ajoutez votre première transaction pour commencer.</p>
    </div>

    <div v-else>
      <Table class="w-full table-fixed" aria-label="Liste des transactions">
        <TableHeader>
          <TableRow class="border-b border-border bg-muted/50">
            <TableHead class="w-28 py-3 px-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground sm:w-32 sm:px-4">Date</TableHead>
            <TableHead class="py-3 px-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground sm:px-4">Description</TableHead>
            <TableHead class="hidden w-40 py-3 px-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground sm:table-cell sm:px-4">Compte</TableHead>
            <TableHead class="w-32 py-3 px-3 text-right text-xs font-medium uppercase tracking-wider text-muted-foreground sm:px-4">Montant</TableHead>
            <TableHead class="w-12 py-3 px-2 text-right text-xs font-medium uppercase tracking-wider text-muted-foreground sm:w-16">
              <span class="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody class="divide-y divide-border">
          <TableRow
              v-for="transaction in transactions"
              :key="transaction.id"
              class="transition-colors hover:bg-muted/50"
          >
            <TableCell class="whitespace-nowrap px-3 py-3 text-sm text-muted-foreground sm:px-4">
              {{ formatDate(transaction.date) }}
            </TableCell>
            <TableCell class="px-3 py-3 text-sm text-foreground sm:px-4">
              <div class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span class="block truncate">{{ transaction.description }}</span>
                <div class="flex min-w-0 items-center gap-2">
                  <span v-if="transaction.category" class="w-fit max-w-full shrink-0 truncate rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground sm:max-w-[12rem]">
                    {{ transaction.category }}
                  </span>
                  <span class="truncate text-xs text-muted-foreground sm:hidden">
                    {{ transaction.accountName || '—' }}
                  </span>
                </div>
              </div>
            </TableCell>
            <TableCell class="hidden px-3 py-3 text-sm text-muted-foreground sm:table-cell sm:px-4">
              <span class="block truncate">{{ transaction.accountName || '—' }}</span>
            </TableCell>
            <TableCell
                class="whitespace-nowrap px-3 py-3 text-right text-sm font-medium tabular-nums sm:px-4"
                :class="getTransactionClass(transaction)"
            >
              {{ getTransactionSign(transaction) }} {{ formatCurrency(transaction.amount) }}
            </TableCell>
            <TableCell class="whitespace-nowrap px-2 py-3 text-right">
              <DropdownMenuRoot>
                <DropdownMenuTrigger as-child>
                  <Button
                      variant="ghost"
                      size="icon-sm"
                      :aria-label="`Actions pour ${transaction.description}`"
                  >
                    <EllipsisVertical class="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuContent
                      align="end"
                      :side-offset="6"
                      class="z-50 min-w-[9rem] overflow-hidden rounded-lg border border-border bg-popover p-1 shadow-lg"
                  >
                    <DropdownMenuItem
                        class="flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground outline-none transition-colors data-[highlighted]:bg-accent"
                        @select="$emit('edit', transaction)"
                    >
                      <SquarePen class="h-4 w-4" />
                      Modifier
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        class="flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-negative outline-none transition-colors data-[highlighted]:bg-accent"
                        @select="$emit('delete', transaction)"
                    >
                      <TrashIcon class="h-4 w-4" />
                      Supprimer
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        class="flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground outline-none transition-colors data-[highlighted]:bg-accent"
                        @select="$emit('magic', transaction)"
                    >
                      <Sparkles class="h-4 w-4" />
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
import { EllipsisVertical, ReceiptText, SquarePen, TrashIcon, Sparkles } from 'lucide-vue-next'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import { Button } from '~/components/ui/button'

defineProps({
  loading: Boolean,
  transactions: { type: Array, default: () => [] }
})

defineEmits(['edit', 'delete', 'magic'])

const isIncome = (transaction) => transaction.typeTransaction === 'revenu'
const getTransactionClass = (transaction) => isIncome(transaction) ? 'text-positive' : 'text-negative'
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
