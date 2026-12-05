<template>
  <div class="flex items-center gap-2" role="group" aria-label="Couleur d'accent">
    <button
        v-for="accent in accents"
        :key="accent.id"
        type="button"
        class="h-6 w-6 rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        :class="current === accent.id ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background' : 'ring-1 ring-black/10 dark:ring-white/20'"
        :style="{ backgroundColor: accent.color }"
        :title="accent.label"
        :aria-label="accent.label"
        :aria-pressed="current === accent.id"
        @click="select(accent.id)"
    />
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const accents = [
  { id: 'emerald', label: 'Émeraude', color: '#059669' },
  { id: 'blue', label: 'Bleu', color: '#2563eb' },
  { id: 'violet', label: 'Violet', color: '#7c3aed' },
  { id: 'amber', label: 'Ambre', color: '#d97706' },
  { id: 'rose', label: 'Rose', color: '#e11d48' },
]

const current = ref('emerald')

onMounted(() => {
  current.value = document.documentElement.dataset.accent || 'emerald'
  window.addEventListener('airgap:accent', onAccentChange)
})

onUnmounted(() => {
  window.removeEventListener('airgap:accent', onAccentChange)
})

function onAccentChange(event) {
  current.value = event.detail
}

function select(id) {
  current.value = id
  document.documentElement.dataset.accent = id
  try {
    localStorage.setItem('accent', id)
  } catch {
    /* stockage indisponible */
  }
  window.dispatchEvent(new CustomEvent('airgap:accent', { detail: id }))
}
</script>
