<template>
  <div
      class="rounded-xl border px-4 py-3"
      :class="notice.tone === 'negative' ? 'border-negative/30 bg-negative/5' : 'border-warning/30 bg-warning/5'"
      role="alert"
  >
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div class="flex items-start gap-2">
        <AlertTriangle
            class="mt-0.5 h-4 w-4 shrink-0"
            :class="notice.tone === 'negative' ? 'text-negative' : 'text-warning'"
            aria-hidden="true"
        />
        <div>
          <p class="text-[13px] font-medium text-foreground">{{ notice.title }}</p>
          <p class="mt-0.5 text-xs text-muted-foreground">{{ notice.message }}</p>
        </div>
      </div>
      <button
          type="button"
          class="btn btn-outline h-8 shrink-0 px-3 text-[13px]"
          :disabled="loading"
          @click="emit('reconnect')"
      >
        <Loader2 v-if="loading" class="h-4 w-4 animate-spin" aria-hidden="true" />
        {{ notice.actionLabel }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AlertTriangle, Loader2 } from 'lucide-vue-next'
import type { BankExpirationNotice } from '~/lib/bankUi'

defineProps<{
    notice: BankExpirationNotice
    loading?: boolean
}>()

const emit = defineEmits<{
    reconnect: []
}>()
</script>
