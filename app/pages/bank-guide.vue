<template>
  <div>
    <PageHeader
        title="Guide de connexion bancaire"
        description="Le parcours complet, pas à pas, pour relier votre banque à AirGap."
    >
      <template #actions>
        <NuxtLink v-if="bankEnabled" to="/bank-sync" class="btn btn-primary px-3 text-[13px]">
          <Landmark class="h-4 w-4" aria-hidden="true" />
          Reprendre le parcours
        </NuxtLink>
      </template>
    </PageHeader>

    <EmptyState
        v-if="!bankEnabled"
        :icon="Database"
        title="Connexion bancaire indisponible"
        description="Cette fonctionnalité n’est pas activée sur cette instance. L’import CSV reste disponible."
    >
      <NuxtLink to="/transactions" class="btn btn-primary mt-2">Importer un CSV</NuxtLink>
    </EmptyState>

    <div v-else class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <BankBetaBanner class="lg:col-span-2" />

      <div class="space-y-4">
        <section class="card p-5">
          <h2 class="text-base font-semibold tracking-tight text-foreground">Avant de commencer</h2>
          <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
            La connexion bancaire est <strong class="font-medium text-foreground">optionnelle</strong> et
            <strong class="font-medium text-foreground">réversible</strong>. AirGap utilise Enable Banking, un
            agrégateur PSD2 en lecture seule : aucun paiement ne peut être déclenché et vos identifiants bancaires ne
            sont jamais stockés par AirGap.
          </p>
          <ul class="mt-3 grid gap-2 text-[13px] text-muted-foreground sm:grid-cols-2">
            <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Environ 15 minutes.</li>
            <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Une adresse email valide.</li>
            <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Enable Banking gratuit en usage personnel.</li>
            <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> L’import CSV reste disponible.</li>
          </ul>
        </section>

        <section class="card p-5">
          <h2 class="text-base font-semibold tracking-tight text-foreground">Les deux connexions</h2>
          <ol class="mt-3 space-y-3 text-sm">
            <li class="rounded-xl border border-border p-3">
              <p class="text-[13px] font-medium text-foreground">1. Votre compte Enable Banking</p>
              <p class="mt-1 text-muted-foreground">
                Créez un compte sur enablebanking.com avec votre email. AirGap ne voit jamais ce mot de passe.
              </p>
            </li>
            <li class="rounded-xl border border-border p-3">
              <p class="text-[13px] font-medium text-foreground">2. Votre connexion bancaire PSD2</p>
              <p class="mt-1 text-muted-foreground">
                Dans le panel Enable Banking, « Activate by linking accounts » ouvre le site de votre banque. C’est
                cette autorisation qui permet la lecture des comptes. Elle expire après 90 à 180 jours.
              </p>
            </li>
          </ol>
        </section>

        <section class="card p-5">
          <h2 class="text-base font-semibold tracking-tight text-foreground">Étape par étape</h2>
          <ol class="mt-3 space-y-4 text-sm">
            <li>
              <p class="text-[13px] font-medium text-foreground">Étape 1 — Créer le compte Enable Banking</p>
              <p class="mt-1 text-muted-foreground">
                Ouvrez <a href="https://enablebanking.com" target="_blank" rel="noopener noreferrer" class="font-medium text-primary-600 hover:underline">enablebanking.com</a>,
                créez votre compte, puis revenez dans AirGap et cochez « J’ai créé mon compte ».
              </p>
            </li>
            <li>
              <p class="text-[13px] font-medium text-foreground">Étape 2 — Créer l’application</p>
              <p class="mt-1 text-muted-foreground">
                Dans la console Enable Banking, créez une application. Reportez-y l’URL de retour affichée par AirGap,
                puis choisissez l’environnement Sandbox ou Production. AirGap génère le certificat et chiffre la clé
                privée ; vous n’avez qu’à coller l’App ID.
              </p>
            </li>
            <li>
              <p class="text-[13px] font-medium text-foreground">Étape 3 — Autoriser la lecture des comptes</p>
              <p class="mt-1 text-muted-foreground">
                Ouvrez le panel Enable Banking, cliquez sur « Activate by linking accounts », choisissez votre banque
                et sélectionnez au moins un compte. Revenez dans AirGap et cochez « J’ai lié mes comptes ».
              </p>
            </li>
            <li>
              <p class="text-[13px] font-medium text-foreground">Étape 4 — Vérifier la configuration</p>
              <p class="mt-1 text-muted-foreground">
                AirGap vérifie la clé, l’environnement, l’URL de retour, l’activation de l’application et le service
                AIS. Chaque erreur affiche une action concrète à effectuer.
              </p>
            </li>
            <li>
              <p class="text-[13px] font-medium text-foreground">Étape 5 — Choisir les comptes et l’historique</p>
              <p class="mt-1 text-muted-foreground">
                Sélectionnez les comptes à suivre, l’historique (30, 90 ou 180 jours) et le compte AirGap cible. Par
                défaut : tous les comptes, 90 jours, nouveaux comptes AirGap, transactions non catégorisées.
              </p>
            </li>
            <li>
              <p class="text-[13px] font-medium text-foreground">Étape 6 — Importer et vérifier</p>
              <p class="mt-1 text-muted-foreground">
                AirGap importe les soldes et les transactions, sans doublon. Le résultat indique les comptes et
                transactions importés, avec la possibilité d’annuler le lot.
              </p>
            </li>
          </ol>
        </section>

        <section class="card p-5">
          <h2 class="text-base font-semibold tracking-tight text-foreground">Après la connexion</h2>
          <ul class="mt-3 space-y-2 text-sm text-muted-foreground">
            <li class="flex gap-2"><RefreshCw class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> « Synchroniser » relance un import manuel (4 fois par jour maximum).</li>
            <li class="flex gap-2"><Link2 class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> « Reconnecter » renouvelle le consentement sans perdre le rattachement des comptes.</li>
            <li class="flex gap-2"><Unplug class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> « Déconnecter » révoque l’accès. Les transactions importées sont conservées par défaut.</li>
          </ul>
        </section>

        <section class="card p-5">
          <h2 class="text-base font-semibold tracking-tight text-foreground">Erreurs fréquentes</h2>
          <div class="mt-3 overflow-x-auto">
            <table class="w-full min-w-[520px] text-left text-[13px]">
              <thead class="text-muted-foreground">
                <tr class="border-b border-border">
                  <th class="py-2 pr-3 font-medium">Symptôme</th>
                  <th class="py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody class="text-muted-foreground">
                <tr class="border-b border-border/60">
                  <td class="py-2 pr-3">Configuration refusée (401)</td>
                  <td class="py-2">Vérifiez que l’App ID, le certificat et l’environnement correspondent.</td>
                </tr>
                <tr class="border-b border-border/60">
                  <td class="py-2 pr-3">URL de retour absente</td>
                  <td class="py-2">Recopiez l’URL affichée par AirGap dans l’application Enable Banking.</td>
                </tr>
                <tr class="border-b border-border/60">
                  <td class="py-2 pr-3">Aucun compte partagé</td>
                  <td class="py-2">Relancez « Activate by linking accounts » et sélectionnez un compte.</td>
                </tr>
                <tr class="border-b border-border/60">
                  <td class="py-2 pr-3">Consentement expiré</td>
                  <td class="py-2">Cliquez sur « Reconnecter » depuis les paramètres.</td>
                </tr>
                <tr class="border-b border-border/60">
                  <td class="py-2 pr-3">Devise non prise en charge</td>
                  <td class="py-2">Seuls les comptes en euros sont synchronisés dans cette version.</td>
                </tr>
                <tr>
                  <td class="py-2 pr-3">Enable Banking indisponible</td>
                  <td class="py-2">Réessayez plus tard ; l’import CSV reste utilisable.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="card p-5">
          <h2 class="text-base font-semibold tracking-tight text-foreground">Vie privée et sécurité</h2>
          <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
            AirGap conserve la clé privée de votre application Enable Banking chiffrée dans votre base. Les échanges
            passent par l’API Enable Banking ; aucun contrat bancaire n’est détenu par l’opérateur d’AirGap. Vous
            pouvez supprimer la connexion et les transactions importées à tout moment. L’import CSV reste le chemin
            par défaut si vous ne souhaitez pas connecter votre banque.
          </p>
        </section>
      </div>

      <aside class="space-y-4">
        <div class="card p-4">
          <p class="text-[13px] font-medium text-foreground">Besoin d’aide ?</p>
          <p class="mt-1 text-[13px] text-muted-foreground">
            Copiez le diagnostic depuis le wizard : il ne contient aucune clé ni donnée bancaire.
          </p>
          <NuxtLink to="/bank-sync" class="btn btn-outline mt-2 px-3 text-[13px]">
            <CircleHelp class="h-4 w-4" aria-hidden="true" />
            Ouvrir l’aide
          </NuxtLink>
        </div>

        <div class="card p-4">
          <p class="text-[13px] font-medium text-foreground">Gérer la connexion</p>
          <NuxtLink to="/settings#connexion-bancaire" class="btn btn-ghost mt-2 px-3 text-[13px]">
            <Settings class="h-4 w-4" aria-hidden="true" />
            Paramètres
          </NuxtLink>
        </div>

        <div class="card p-4">
          <p class="text-[13px] font-medium text-foreground">Pas de connexion bancaire ?</p>
          <NuxtLink to="/transactions" class="btn btn-ghost mt-2 px-3 text-[13px]">
            <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
            Importer un CSV
          </NuxtLink>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  Check,
  CircleHelp,
  Database,
  FileSpreadsheet,
  Landmark,
  Link2,
  RefreshCw,
  Settings,
  Unplug
} from 'lucide-vue-next'

definePageMeta({ middleware: ['authenticated'] })
useHead({ title: 'Guide de connexion bancaire' })

const bankEnabled = useBankSyncEnabled()
</script>
