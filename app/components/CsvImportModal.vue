<template>
  <AppModal
      :model-value="modelValue"
      title="Importer un relevé CSV"
      description="Vérifiez le format de votre fichier, puis lancez l'import."
      @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4 text-sm">
      <div class="flex items-start gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2.5">
        <Wallet class="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p class="text-[13px] text-muted-foreground">
          Les transactions seront ajoutées au compte
          <span v-if="accountName" class="font-medium text-foreground">« {{ accountName }} »</span>
          <span v-else class="font-medium text-foreground">par défaut</span>.
          Choisissez un compte dans le filtre <span class="font-medium text-foreground">Compte</span> avant l'import pour changer de destination.
        </p>
      </div>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Colonnes attendues</h3>
        <dl class="mt-2 divide-y divide-border">
          <div v-for="column in columns" :key="column.label" class="flex items-start justify-between gap-4 py-2">
            <dt class="text-[13px] text-muted-foreground">{{ column.label }}</dt>
            <dd class="text-right text-[13px] font-medium text-foreground">{{ column.value }}</dd>
          </div>
        </dl>
        <p class="mt-2 text-xs text-muted-foreground">
          Montant signé dans une seule colonne (négatif pour une dépense, positif pour un revenu),
          ou deux colonnes Débit / Crédit reconnues automatiquement.
        </p>
      </section>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Formats acceptés</h3>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-[13px] text-muted-foreground">
          <li>Date au format <span class="font-medium text-foreground">JJ/MM/AAAA</span> ou <span class="font-medium text-foreground">AAAA-MM-JJ</span>.</li>
          <li>Montant décimal avec virgule ou point (<span class="font-mono">12,50</span> ou <span class="font-mono">12.50</span>).</li>
          <li>Séparateur virgule ou point-virgule, détecté automatiquement.</li>
          <li>Première ligne du fichier = en-têtes de colonnes.</li>
        </ul>
      </section>

      <p class="text-xs text-muted-foreground">
        Les lignes déjà importées sur le même compte (même date, montant signé et libellé)
        sont ignorées automatiquement.
      </p>
    </div>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('update:modelValue', false)">Annuler</button>
      <button type="button" class="btn btn-primary" :disabled="isParsing" @click="emit('select-file')">
        <FileUp class="h-4 w-4" aria-hidden="true" />
        {{ isParsing ? 'Import…' : 'Choisir un fichier' }}
      </button>
    </template>
  </AppModal>
</template>

<script setup>
import { FileUp, Wallet } from 'lucide-vue-next'

defineProps({
  modelValue: { type: Boolean, default: false },
  accountName: { type: String, default: '' },
  isParsing: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'select-file'])

const columns = [
  { label: 'Date', value: 'JJ/MM/AAAA' },
  { label: 'Libellé (ou Label)', value: 'Description du mouvement' },
  { label: 'Montant', value: 'Valeur signée' },
]
</script>
