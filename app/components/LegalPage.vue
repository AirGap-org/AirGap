<template>
  <article>
    <header class="border-b border-border pb-6">
      <p class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Informations légales</p>
      <h1 class="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{{ title }}</h1>
      <p v-if="description" class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ description }}</p>
      <p class="mt-3 text-xs text-muted-foreground">Dernière mise à jour : {{ LEGAL_LAST_UPDATED }}</p>
    </header>

    <div
        v-if="!isComplete"
        role="status"
        class="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
    >
      <p class="font-medium">Page à compléter par l'opérateur de cette instance.</p>
      <p class="mt-1 text-[13px]">
        Les informations suivantes ne sont pas encore configurées :
        <span class="font-medium">{{ missing.join(', ') }}</span>.
      </p>
      <p class="mt-1 text-[13px]">
        Renseignez les variables <code class="rounded bg-amber-500/10 px-1 py-0.5 font-mono text-[12px]">NUXT_PUBLIC_LEGAL_*</code>
        décrites dans le fichier <code class="rounded bg-amber-500/10 px-1 py-0.5 font-mono text-[12px]">.env.example</code>.
      </p>
    </div>

    <div class="mt-8 space-y-8">
      <slot />
    </div>
  </article>
</template>

<script setup lang="ts">
const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
})

const { missing, isComplete } = useLegalConfig()

useHead(() => ({
  title: `AirGap | ${props.title}`,
  meta: props.description ? [{ name: 'description', content: props.description }] : [],
}))
</script>
