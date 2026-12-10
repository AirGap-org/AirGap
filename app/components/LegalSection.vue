<template>
  <section>
    <h2 class="text-lg font-semibold tracking-tight text-foreground">{{ title }}</h2>
    <div class="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps({
  title: { type: String, required: true },
})
</script>
