<template>
  <div
      aria-live="polite"
      aria-atomic="false"
      class="pointer-events-none fixed inset-x-4 bottom-safe z-[70] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end"
  >
    <TransitionGroup name="toast" tag="div" class="flex w-full flex-col items-center gap-2 md:items-end">
      <div
          v-for="toast in toasts"
          :key="toast.id"
          class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg border bg-popover px-3 py-2.5 text-sm text-foreground shadow-xl"
          :class="toneClass(toast.tone)"
          role="status"
      >
        <span class="h-2 w-2 shrink-0 rounded-full" :class="dotClass(toast.tone)" aria-hidden="true" />
        <p class="min-w-0 flex-1">{{ toast.message }}</p>
        <button
            v-if="toast.action"
            type="button"
            class="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[13px] font-medium text-primary-600 transition-colors hover:bg-accent"
            @click="runAction(toast)"
        >
          {{ toast.action.label }}
        </button>
        <button
            type="button"
            class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7 sm:w-7"
            aria-label="Fermer la notification"
            @click="dismiss(toast.id)"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup>
import { X } from 'lucide-vue-next'
import { useToast } from '~/composables/useToast'

const { toasts, dismiss, runAction } = useToast()

function toneClass(tone) {
  if (tone === 'positive') return 'border-positive/30'
  if (tone === 'negative') return 'border-destructive/30'
  return 'border-border'
}

function dotClass(tone) {
  if (tone === 'positive') return 'bg-positive'
  if (tone === 'negative') return 'bg-destructive'
  return 'bg-muted-foreground'
}
</script>

<style scoped>
.toast-enter-active,
.toast-leave-active {
    transition: opacity 150ms ease, transform 150ms ease;
}

.toast-enter-from,
.toast-leave-to {
    opacity: 0;
    transform: translateY(4px);
}
</style>
