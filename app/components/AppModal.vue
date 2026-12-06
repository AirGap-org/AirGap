<template>
  <div v-if="modelValue" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
    <div class="fixed inset-0 bg-black/40 backdrop-blur-sm" @click="close" />

    <div
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
        class="relative w-full max-w-lg rounded-t-2xl border border-border bg-card shadow-2xl outline-none sm:rounded-xl"
    >
      <div class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span
                v-if="tone !== 'none'"
                class="h-2 w-2 shrink-0 rounded-full"
                :class="tone === 'positive' ? 'bg-positive' : 'bg-negative'"
            />
            <h2 class="text-base font-semibold tracking-tight text-foreground">{{ title }}</h2>
          </div>
          <p v-if="description" class="mt-0.5 text-sm text-muted-foreground">{{ description }}</p>
        </div>
        <button
            type="button"
            class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Fermer"
            @click="close"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div v-if="$slots.default" class="max-h-[70vh] overflow-y-auto px-5 py-4">
        <slot />
      </div>

      <div v-if="$slots.footer" class="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import { useDialogFocus } from '~/composables/useDialogFocus'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  tone: { type: String, default: 'none' },
})

const emit = defineEmits(['update:modelValue'])

const dialogRef = ref(null)

function close() {
  emit('update:modelValue', false)
}

useDialogFocus(() => props.modelValue, dialogRef, close)
</script>
