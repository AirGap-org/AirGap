<template>
  <AppModal
      :model-value="isOpen"
      title="Paramètres d'importation CSV"
      description="Le format attendu pour vos relevés bancaires."
      @update:model-value="closeModal"
  >
    <dl class="divide-y divide-border">
      <div v-for="spec in specs" :key="spec.label" class="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
        <dt class="text-sm text-muted-foreground">{{ spec.label }}</dt>
        <dd class="text-sm font-medium text-foreground">{{ spec.value }}</dd>
      </div>
    </dl>

    <template #footer>
      <button type="button" class="btn btn-primary" @click="closeModal">Fermer</button>
    </template>
  </AppModal>
</template>

<script setup>
defineProps({
  isOpen: { type: Boolean, default: false }
})

const emit = defineEmits(['update:isOpen'])

const specs = [
  { label: 'Format de fichier', value: 'Excel 2000' },
  { label: 'Format des dates', value: 'JJ/MM/AAAA' },
  { label: 'Séparateur de champs', value: 'Virgule (,)' },
  { label: 'Montants sur', value: 'Une seule colonne' },
  { label: 'Séparateur décimal', value: 'Point (.)' },
]

function closeModal() {
  emit('update:isOpen', false)
}
</script>
