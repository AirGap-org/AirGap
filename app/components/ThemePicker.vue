<template>
  <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Palette de couleurs">
    <button
        v-for="theme in themes"
        :key="theme.id"
        type="button"
        class="h-5 w-5 rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        :class="current === theme.id ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background' : 'ring-1 ring-black/10 dark:ring-white/20'"
        :style="{ background: `linear-gradient(135deg, ${theme.income} 0 50%, ${theme.expense} 50% 100%)` }"
        :title="theme.label"
        :aria-label="theme.label"
        :aria-pressed="current === theme.id"
        @click="select(theme.id)"
    />
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const themes = [
  { id: 'classic', label: 'Classique — vert / brique', income: '#1f7a5a', expense: '#bf4f49' },
  { id: 'ocean', label: 'Océan — bleu acier / terracotta', income: '#2e6fa8', expense: '#bd6741' },
  { id: 'aurora', label: 'Aurore — violet / rose poudré', income: '#6b4fa0', expense: '#b24d68' },
  { id: 'prune', label: 'Prune — prune / ambre doux', income: '#7a4f72', expense: '#ac763a' },
  { id: 'slate', label: 'Ardoise — bleu-gris / vieux rose', income: '#51647a', expense: '#a55a6a' },
]

const legacyMapping = {
  emerald: 'classic',
  blue: 'ocean',
  violet: 'aurora',
  amber: 'prune',
  rose: 'aurora',
  earth: 'prune',
}

const current = ref('classic')

onMounted(() => {
  const stored = localStorage.getItem('palette')
  const legacy = localStorage.getItem('accent')
  const value = stored || (legacy ? legacyMapping[legacy] : null) || document.documentElement.dataset.palette || 'classic'
  current.value = themes.some((theme) => theme.id === value) ? value : 'classic'
  document.documentElement.dataset.palette = current.value
  window.addEventListener('airgap:palette', onPaletteChange)
})

onUnmounted(() => {
  window.removeEventListener('airgap:palette', onPaletteChange)
})

function onPaletteChange(event) {
  current.value = event.detail
}

function select(id) {
  current.value = id
  document.documentElement.dataset.palette = id
  try {
    localStorage.setItem('palette', id)
    localStorage.removeItem('accent')
  } catch {
    /* stockage indisponible */
  }
  window.dispatchEvent(new CustomEvent('airgap:palette', { detail: id }))
}
</script>
