<template>
  <div class="flex flex-col gap-2 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-[13px] sm:flex-row sm:items-center sm:justify-between">
    <p class="text-muted-foreground">
      <Badge tone="warning" class="mr-2 align-middle">Bêta</Badge>
      La connexion bancaire est en cours de validation. Vos retours aident à corriger les derniers blocages.
    </p>
    <a
        :href="feedbackUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="btn btn-outline h-8 shrink-0 px-3 text-[13px]"
    >
      <MessageSquareWarning class="h-4 w-4" aria-hidden="true" />
      Signaler un problème
      <span class="sr-only">(nouvel onglet)</span>
    </a>
  </div>
</template>

<script setup lang="ts">
import { MessageSquareWarning } from 'lucide-vue-next'

const config = useRuntimeConfig()
const feedbackUrl = computed(() => String(
  (config.public as { bankFeedbackUrl?: unknown }).bankFeedbackUrl
  || 'https://gitlab.com/airgap-app/AirGap/-/issues/new?issuable_template=bank_beta'
))
</script>
