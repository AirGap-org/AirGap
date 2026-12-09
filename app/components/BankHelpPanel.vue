<template>
  <AppModal
      :model-value="modelValue"
      title="Aide à la connexion bancaire"
      description="Les réponses aux blocages les plus fréquents."
      @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-5 text-sm">
      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Les deux connexions à créer</h3>
        <ul class="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
          <li>
            <strong class="font-medium text-foreground">Connexion Enable Banking</strong> : vous créez votre propre
            compte et votre application. C’est gratuit pour un usage personnel.
          </li>
          <li>
            <strong class="font-medium text-foreground">Connexion bancaire (PSD2)</strong> : dans le panel Enable
            Banking, « Activate by linking accounts » autorise la lecture de vos comptes. AirGap ne stocke jamais vos
            identifiants bancaires et ne peut pas déclencher de paiement.
          </li>
        </ul>
      </section>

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
          Relancez ensuite la connexion depuis AirGap. Si le problème persiste, vérifiez que la banque est bien
          disponible pour votre pays.
        </p>
      </section>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Le consentement a expiré</h3>
        <p class="mt-1.5 text-muted-foreground">
          Une connexion bancaire PSD2 expire après 90 à 180 jours selon la banque. Utilisez « Reconnecter » depuis les
          paramètres : les comptes et l’historique déjà importés sont conservés.
        </p>
      </section>

      <section>
        <h3 class="text-[13px] font-semibold text-foreground">Une devise n’est pas prise en charge</h3>
        <p class="mt-1.5 text-muted-foreground">
          Cette version importe uniquement les comptes en euros. Les autres comptes restent visibles mais sont ignorés
          lors de la synchronisation.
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

      <section class="rounded-xl border border-border bg-muted/40 p-3">
        <h3 class="text-[13px] font-semibold text-foreground">Copier le diagnostic</h3>
        <p class="mt-1 text-[13px] text-muted-foreground">
          Envoyez ce résumé au support. Il ne contient ni clé, ni identifiant bancaire, ni donnée personnelle.
        </p>
        <pre
            v-if="diagnostic"
            class="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background p-2 text-[11px] leading-relaxed text-muted-foreground"
        >{{ diagnostic }}</pre>
        <CopyButton
            v-if="diagnostic"
            class="mt-2"
            :value="diagnostic"
            label="Copier le diagnostic"
            copied-label="Diagnostic copié"
        />
      </section>

      <NuxtLink
          to="/bank-guide"
          class="inline-flex items-center gap-1 text-[13px] font-medium text-primary-600 hover:underline"
          @click="emit('update:modelValue', false)"
      >
        Ouvrir le guide complet
        <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
      </NuxtLink>
    </div>

    <template #footer>
      <button type="button" class="btn btn-primary" @click="emit('update:modelValue', false)">
        Compris
      </button>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { ArrowRight, ExternalLink, FileSpreadsheet } from 'lucide-vue-next'

defineProps<{
  modelValue: boolean
  diagnostic?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>
