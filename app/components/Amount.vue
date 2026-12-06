<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <span class="tabular-nums" :class="toneClass">{{ display }}</span>
</template>

<script setup>
import { computed } from 'vue'
import { formatCurrency, formatSignedCurrency } from '~/lib/format'

const props = defineProps({
  value: { type: [Number, String], default: 0 },
  signed: { type: Boolean, default: false },
  tone: { type: String, default: 'none' },
  maximumFractionDigits: { type: Number, default: undefined },
})

const numericValue = computed(() => Number(props.value) || 0)

const display = computed(() => {
  const options = props.maximumFractionDigits === undefined
      ? {}
      : { maximumFractionDigits: props.maximumFractionDigits }
  return props.signed
      ? formatSignedCurrency(numericValue.value, options)
      : formatCurrency(numericValue.value, options)
})

const toneClass = computed(() => {
  if (props.tone === 'auto') return numericValue.value >= 0 ? 'text-positive' : 'text-negative'
  if (props.tone === 'positive') return 'text-positive'
  if (props.tone === 'negative') return 'text-negative'
  return ''
})
</script>
