<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <span class="badge" :class="toneClass"><slot /></span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  tone: { type: String, default: 'neutral' },
})

const toneClasses = {
  neutral: '',
  positive: 'border-positive/30 text-positive',
  negative: 'border-negative/30 text-negative',
  warning: 'border-warning/30 text-warning',
  primary: 'border-primary/30 bg-primary/10 text-primary-700',
}

const toneClass = computed(() => toneClasses[props.tone] ?? '')
</script>
