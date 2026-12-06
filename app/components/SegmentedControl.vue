<template>
  <div class="flex flex-wrap gap-1 rounded-lg border border-border bg-muted p-1" role="group" :aria-label="ariaLabel || undefined">
    <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
        :class="modelValue === option.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
        :aria-pressed="modelValue === option.value"
        @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<script setup>
defineProps({
  modelValue: { type: [String, Number], required: true },
  options: { type: Array, required: true },
  ariaLabel: { type: String, default: '' },
})

defineEmits(['update:modelValue'])
</script>
