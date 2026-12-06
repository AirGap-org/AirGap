<template>
  <AppModal
      :model-value="state.open"
      :title="state.options?.title || ''"
      :description="state.options?.description || ''"
      :tone="state.options?.tone === 'danger' ? 'negative' : 'none'"
      @update:model-value="resolve(false)"
  >
    <template #footer>
      <button type="button" class="btn btn-ghost" data-autofocus @click="resolve(false)">
        {{ state.options?.cancelLabel || 'Annuler' }}
      </button>
      <button
          type="button"
          class="btn"
          :class="state.options?.tone === 'danger' ? 'bg-destructive text-destructive-foreground' : 'btn-primary'"
          @click="resolve(true)"
      >
        {{ state.options?.confirmLabel || 'Confirmer' }}
      </button>
    </template>
  </AppModal>
</template>

<script setup>
import { useConfirm } from '~/composables/useConfirm'

const { state, resolve } = useConfirm()
</script>
