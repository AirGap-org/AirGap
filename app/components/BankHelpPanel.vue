<template>
  <AppModal
      :model-value="modelValue"
      title="Aide à la connexion bancaire"
      description="Les réponses aux blocages les plus fréquents."
      @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4 text-sm">
      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Pourquoi ma configuration est-elle refusée ?</h3>
        <ul class="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
          <li>L’URL de retour doit être identique, au caractère près, à celle enregistrée dans Enable Banking.</li>
          <li>L’application doit être active et le service AIS autorisé.</li>
          <li>Le certificat doit correspondre à la clé privée et à l’environnement (Sandbox ou Production).</li>
        </ul>
      </section>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">La banque ne renvoie aucun compte</h3>
        <p class="mt-1.5 text-muted-foreground">
          Dans la console Enable Banking, ouvrez « Activate by linking accounts » et sélectionnez au moins un compte.
          Relancez ensuite la connexion depuis AirGap.
        </p>
      </section>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Je préfère ne pas connecter ma banque</h3>
        <p class="mt-1.5 text-muted-foreground">
          L’import CSV reste disponible et ne nécessite aucune configuration.
        </p>
        <NuxtLink
            to="/transactions"
            class="btn btn-outline mt-2 px-3 text-[13px]"
            @click="emit('update:modelValue', false)"
        >
          <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
          Importer un CSV
        </NuxtLink>
      </section>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Où trouver mon App ID et mon certificat ?</h3>
        <p class="mt-1.5 text-muted-foreground">
          Dans la console Enable Banking, section « Applications ». AirGap ne conserve que la clé chiffrée nécessaire
          aux appels : aucun secret n’est affiché dans cette page.
        </p>
        <a
            href="https://enablebanking.com"
            target="_blank"
            rel="noopener noreferrer"
            class="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-primary-600 hover:underline"
        >
          Ouvrir Enable Banking
          <ExternalLink class="h-3.5 w-3.5" aria-hidden="true" />
          <span class="sr-only">(nouvel onglet)</span>
        </a>
      </section>
    </div>

    <template #footer>
      <button type="button" class="btn btn-primary" @click="emit('update:modelValue', false)">
        Compris
      </button>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { ExternalLink, FileSpreadsheet } from 'lucide-vue-next'

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>
