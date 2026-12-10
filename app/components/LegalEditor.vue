<template>
  <div class="rounded-lg border border-border bg-muted/30 px-4 py-3">
    <dl class="space-y-1 text-sm leading-relaxed">
      <div>
        <dt class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Éditeur</dt>
        <dd class="font-medium text-foreground">{{ config.operator || 'Non renseigné' }}</dd>
      </div>
      <div v-if="config.address">
        <dt class="sr-only">Adresse</dt>
        <dd class="text-muted-foreground">{{ config.address }}</dd>
      </div>
      <div v-if="emailHref">
        <dt class="sr-only">Email de contact</dt>
        <dd>
          <a :href="emailHref" class="legal-link">{{ config.email }}</a>
        </dd>
      </div>
    </dl>
  </div>
</template>

<script setup lang="ts">
const { config, emailHref } = useLegalConfig()
</script>
