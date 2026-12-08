<template>
  <button
      type="button"
      class="btn btn-outline px-3 text-[13px]"
      :aria-label="`${label} : ${value}`"
      @click="copy"
  >
    <Check v-if="copied" class="h-4 w-4 text-positive" aria-hidden="true" />
    <Copy v-else class="h-4 w-4" aria-hidden="true" />
    <span>{{ copied ? copiedLabel : label }}</span>
  </button>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import { useToast } from '~/composables/useToast'

const props = defineProps({
  value: { type: String, required: true },
  label: { type: String, default: 'Copier' },
  copiedLabel: { type: String, default: 'Copié' },
})

const { show } = useToast()
const copied = ref(false)
let resetTimer

/**
 * Fallback pour les navigateurs sans Clipboard API ou en contexte non sécurisé
 * (HTTP local, iframe). Le textarea reste hors écran et est retiré aussitôt.
 */
function copyWithTextarea(value) {
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()

  try {
    return document.execCommand('copy')
  } finally {
    document.body.removeChild(textarea)
  }
}

async function copy() {
  let success = false

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(props.value)
      success = true
    } else {
      success = copyWithTextarea(props.value)
    }
  } catch {
    try {
      success = copyWithTextarea(props.value)
    } catch {
      success = false
    }
  }

  if (!success) {
    show('Copie impossible. Sélectionnez le texte manuellement.', { tone: 'negative' })
    return
  }

  copied.value = true
  show('Copié dans le presse-papiers', { tone: 'positive', duration: 2000 })
  clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    copied.value = false
  }, 2000)
}

onBeforeUnmount(() => clearTimeout(resetTimer))
</script>
