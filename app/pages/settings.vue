<template>
  <div class="py-6 sm:py-8">
    <div class="mx-auto w-full">
      <div class="mb-8">
        <h1 class="page-title">Paramètres</h1>
        <p class="page-subtitle mt-1">Personnalisez AirGap selon vos préférences.</p>
      </div>

      <div class="space-y-4">
        <!-- Apparence -->
        <Item variant="outline" class="rounded-xl border-border bg-card">
          <ItemContent class="flex w-full flex-row items-center justify-between gap-4">
            <div>
              <ItemTitle>Couleur d'accent</ItemTitle>
              <ItemDescription>Émeraude par défaut. Choisissez la teinte qui vous convient.</ItemDescription>
            </div>
            <AccentPicker />
          </ItemContent>
        </Item>

        <!-- Gestion des catégories -->
        <Item variant="outline" class="rounded-xl border-border bg-card">
          <ItemContent class="flex w-full flex-row items-center justify-between gap-4">
            <div>
              <ItemTitle>Gestion des catégories</ItemTitle>
              <ItemDescription>Ajoutez, supprimez ou modifiez vos catégories.</ItemDescription>
            </div>
            <ItemActions class="flex-row-reverse">
              <Button
                  variant="outline"
                  size="sm"
                  @click="() => navigateTo('/categories')"
              >
                Gérer les catégories
              </Button>
            </ItemActions>
          </ItemContent>
        </Item>

        <!-- Importation CSV -->
        <Item variant="outline" class="rounded-xl border-border bg-card">
          <ItemContent class="flex w-full flex-row items-center justify-between gap-4">
            <div>
              <ItemTitle>Options des CSV</ItemTitle>
              <ItemDescription>Les options pour importer vos fichiers CSV de la banque.</ItemDescription>
            </div>
            <ItemActions class="flex-row-reverse">
              <Button
                  variant="outline"
                  size="sm"
                  @click="openCsvImportModal"
              >
                Paramètres d'importation
              </Button>
            </ItemActions>
          </ItemContent>
        </Item>

        <CsvImportModal :is-open="csvImportModalOpen" @update:isOpen="setCsvImportModalOpen" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import CsvImportModal from '~/components/CsvImportModal.vue';

definePageMeta({
  middleware: ['authenticated']
});

const csvImportModalOpen = ref(false);

const openCsvImportModal = () => {
  csvImportModalOpen.value = true;
};

const setCsvImportModalOpen = (value) => {
  csvImportModalOpen.value = value;
};
</script>
