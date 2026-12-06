<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="modelValue" class="fixed inset-0 z-50 flex items-end justify-center">
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm" @click="close" />

        <div
            ref="dialogRef"
            role="dialog"
            aria-modal="true"
            :aria-label="title"
            tabindex="-1"
            class="sheet-panel relative w-full max-w-lg rounded-t-2xl border border-border bg-card shadow-2xl outline-none"
            :style="dragStyle"
        >
          <div
              class="flex touch-none items-center justify-center pb-1 pt-3"
             aria-hidden="true"
              @pointerdown="startDrag"
              @pointermove="moveDrag"
              @pointerup="endDrag"
              @pointercancel="endDrag"
          >
            <span class="h-1.5 w-10 rounded-full bg-border" />
          </div>

          <div v-if="!hideHeader" class="flex items-center justify-between gap-3 px-5 pb-3">
            <h2 class="text-base font-semibold tracking-tight text-foreground">{{ title }}</h2>
            <button
                type="button"
                class="-mr-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                aria-label="Fermer"
                @click="close"
            >
              <X class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div class="max-h-[76dvh] overflow-hidden pb-[env(safe-area-inset-bottom)]">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, ref } from 'vue'
import { X } from 'lucide-vue-next'
import { useDialogFocus } from '~/composables/useDialogFocus'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: 'Détail' },
  hideHeader: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const dialogRef = ref(null)
const dragging = ref(false)
const dragY = ref(0)
const dragStart = ref(0)

function close() {
  emit('update:modelValue', false)
}

useDialogFocus(() => props.modelValue, dialogRef, close)

const dragStyle = computed(() => {
  if (!dragY.value) return {}
  return {
    transform: `translateY(${dragY.value}px)`,
    transition: dragging.value ? 'none' : 'transform 160ms ease',
  }
})

function startDrag(event) {
  dragging.value = true
  dragStart.value = event.clientY
  dragY.value = 0
  event.currentTarget.setPointerCapture?.(event.pointerId)
}

function moveDrag(event) {
  if (!dragging.value) return
  dragY.value = Math.max(0, event.clientY - dragStart.value)
}

function endDrag() {
  if (!dragging.value) return
  dragging.value = false
  if (dragY.value > 80) {
    dragY.value = 0
    close()
    return
  }
  dragY.value = 0
}
</script>
