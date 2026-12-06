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
          <X class="h-4 w-4" />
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
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  tone: { type: String, default: 'none' },
})

const emit = defineEmits(['update:modelValue'])

const dialogRef = ref(null)
let previouslyFocused = null

function close() {
  emit('update:modelValue', false)
}

function getFocusable() {
  if (!dialogRef.value) return []
  return Array.from(dialogRef.value.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((element) => element.offsetParent !== null || element === document.activeElement)
}

async function focusFirst() {
  await nextTick()
  const focusable = getFocusable()
  const preferred = focusable.find((element) => element.hasAttribute('data-autofocus')) || focusable[0] || dialogRef.value
  preferred?.focus?.()
}

function onKeydown(event) {
  if (!props.modelValue) return

  if (event.key === 'Escape') {
    close()
    return
  }

  if (event.key !== 'Tab') return

  const focusable = getFocusable()
  if (!focusable.length) {
    event.preventDefault()
    dialogRef.value?.focus()
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(() => props.modelValue, (open) => {
  if (typeof document === 'undefined') return

  document.body.style.overflow = open ? 'hidden' : ''

  if (open) {
    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    focusFirst()
  } else {
    previouslyFocused?.focus?.()
    previouslyFocused = null
  }
})

onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
  previouslyFocused?.focus?.()
})
</script>
