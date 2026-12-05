<template>
  <div class="flex w-full min-w-0 flex-wrap items-center gap-2 lg:flex-1 lg:flex-nowrap lg:justify-end">
    <Button
        variant="outline"
        class="shrink-0"
        :disabled="isPredicting || isParsing"
        title="Les libellés de transactions sont envoyés au service IA externe"
        aria-label="Catégorisation automatique par IA externe"
        @click="$emit('predict-all')"
    >
      <Sparkles class="h-4 w-4" />
      <span class="hidden xl:inline">Catégorisation auto</span>
    </Button>

    <div
        class="flex h-10 min-w-0 items-center rounded-lg border border-border bg-card px-3 transition-colors focus-within:ring-2 focus-within:ring-ring lg:max-w-xs lg:flex-1">
      <Search class="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
      <Input
          :model-value="searchQuery"
          type="text"
          placeholder="Rechercher..."
          aria-label="Rechercher des transactions"
          class="h-9 w-32 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 lg:w-full"
          @update:model-value="$emit('update:searchQuery', $event)"
      />
    </div>

    <div class="hidden h-6 w-px bg-border sm:block" />

    <div class="min-w-[160px] shrink-0">
      <Select :model-value="accountFilter" @update:model-value="$emit('update:accountFilter', $event)">
        <SelectTrigger class="w-full" aria-label="Filtrer les transactions par compte">
          <SelectValue placeholder="Tous les comptes" />
        </SelectTrigger>
        <SelectContent class="bg-popover">
          <SelectItem value="all" class="cursor-pointer">
            Tous les comptes
          </SelectItem>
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
    </div>

    <input
        ref="fileInput"
        type="file"
        accept=".csv"
        aria-label="Importer un fichier CSV"
        class="hidden"
        @change="onFileSelected"
    >
    <Button
        variant="ghost"
        size="icon"
        class="shrink-0"
        :disabled="isParsing"
        title="Importer CSV"
        aria-label="Importer CSV"
        @click="fileInput?.click()"
    >
      <ArrowUpFromLine class="h-5 w-5" />
    </Button>

    <Button class="shrink-0 sm:ml-auto" @click="$emit('create')">
      <PlusIcon class="h-4 w-4" />
      <span class="hidden sm:inline">Nouvelle transaction</span>
    </Button>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { Button } from '~/components/ui/button'
import { ArrowUpFromLine, PlusIcon, Search, Sparkles } from 'lucide-vue-next'

const props = defineProps({
  searchQuery: { type: String, default: '' },
  isParsing: { type: Boolean, default: false },
  isPredicting: { type: Boolean, default: false },
  accounts: { type: Array, default: () => [] },
  accountFilter: { type: String, default: 'all' }
})

const emit = defineEmits([
  'update:searchQuery',
  'update:accountFilter',
  'file-selected',
  'create',
  'predict-all'
])
const fileInput = ref(null)

const activeAccounts = computed(() => props.accounts.filter((account) => !account.isArchived))

const onFileSelected = (event) => {
  const file = event.target.files?.[0]
  if (file) emit('file-selected', file)
}
</script>
