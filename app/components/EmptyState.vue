<template>
  <div class="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
    <div class="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground">
      <component :is="icon" class="h-5 w-5" aria-hidden="true" />
    </div>
    <div>
      <p class="text-sm font-medium text-foreground">{{ title }}</p>
      <p v-if="description" class="mt-1 text-sm text-muted-foreground">{{ description }}</p>
    </div>
    <slot />
  </div>
</template>

<script setup>
defineProps({
  icon: { type: [Object, Function], required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
})
</script>
