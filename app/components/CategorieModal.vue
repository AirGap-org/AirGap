<template>
  <AppModal
      :model-value="modelValue"
      :title="isEditing ? 'Modifier la catégorie' : 'Nouvelle catégorie'"
      description="Classez vos mouvements par nature."
      @update:model-value="$emit('update:modelValue', $event)"
  >
    <form id="category-form" class="space-y-4" @submit.prevent="submitForm">
      <p v-if="errorMessage" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ errorMessage }}
      </p>

      <div>
        <label for="category-name" class="mb-1.5 block text-[13px] font-medium text-foreground">Nom</label>
        <input
            id="category-name"
            v-model="form.name"
            type="text"
            required
            class="input-base"
            placeholder="Ex. Alimentation"
        >
      </div>

      <div>
        <span class="mb-1.5 block text-[13px] font-medium text-foreground">Type</span>
        <div class="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1">
          <button
              type="button"
              class="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.type === 'depense' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="form.type = 'depense'"
          >
            Dépense
          </button>
          <button
              type="button"
              class="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
              :class="form.type === 'revenu' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="form.type = 'revenu'"
          >
            Revenu
          </button>
        </div>
      </div>
    </form>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="closeModal">Annuler</button>
      <button type="submit" form="category-form" class="btn btn-primary" :disabled="isLoading">
        {{ isLoading ? 'Enregistrement…' : (isEditing ? 'Enregistrer' : 'Créer la catégorie') }}
      </button>
    </template>
  </AppModal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  modelValue: Boolean,
  category: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'category-added', 'category-updated'])

const isLoading = ref(false)
const errorMessage = ref('')

const form = ref({ name: '', type: 'depense' })
const isEditing = computed(() => Boolean(props.category))

watch(() => props.category, (category) => {
  errorMessage.value = ''
  if (category) {
    form.value = {
      name: category.name,
      type: category.typeTransaction === 'revenu' ? 'revenu' : 'depense'
    }
  } else {
    form.value = { name: '', type: 'depense' }
  }
}, { immediate: true })

async function submitForm() {
  errorMessage.value = ''
  if (!form.value.name.trim()) {
    errorMessage.value = 'Saisissez un nom.'
    return
  }

  try {
    isLoading.value = true
    const payload = { name: form.value.name, typeTransaction: form.value.type }

    if (isEditing.value) {
      await $fetch(`/api/categories/${props.category.id}`, { method: 'PATCH', body: payload })
      emit('category-updated')
    } else {
      await $fetch('/api/categories', { method: 'POST', body: payload })
      emit('category-added')
    }
    closeModal()
  } catch (error) {
    console.error('Erreur catégorie :', error)
    errorMessage.value = error?.data?.statusMessage || error?.statusMessage || 'Erreur lors de l’enregistrement.'
  } finally {
    isLoading.value = false
  }
}

function closeModal() {
  emit('update:modelValue', false)
}
</script>
