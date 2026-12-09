<template>
  <section
      v-if="enabled"
      class="card p-5"
      aria-labelledby="bank-connection-title"
  >
    <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <h2 id="bank-connection-title" class="text-sm font-semibold text-foreground">
          {{ variant === 'compact' ? 'Automatiser mes relevés' : 'Connexion bancaire' }}
        </h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          {{ variant === 'compact'
            ? 'Connectez votre banque pour importer comptes et transactions sans CSV.'
            : 'Importez automatiquement vos comptes et transactions. Optionnel, réversible et compatible avec l’import CSV.' }}
        </p>
      </div>
      <Badge v-if="configured" :tone="statusBadge.tone">{{ statusBadge.label }}</Badge>
    </div>

    <template v-if="!configured">
      <div class="mt-4 flex flex-col gap-3 rounded-xl border border-dashed border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-3">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Landmark class="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p class="text-[13px] font-medium text-foreground">Aucune banque connectée</p>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Le parcours guidé prend environ 15 minutes. Vos identifiants bancaires ne sont jamais stockés par AirGap.
            </p>
          </div>
        </div>
        <NuxtLink to="/bank-sync" class="btn btn-primary h-9 shrink-0 px-3 text-[13px]">
          <Landmark class="h-4 w-4" aria-hidden="true" />
          Connecter ma banque
        </NuxtLink>
      </div>
    </template>

    <template v-else>
      <dl v-if="variant === 'full'" class="mt-4 grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg border border-border bg-muted/30 px-3 py-2">
          <dt class="text-xs text-muted-foreground">Banque</dt>
          <dd class="mt-0.5 truncate text-[13px] font-medium text-foreground">{{ bankName }}</dd>
        </div>
        <div class="rounded-lg border border-border bg-muted/30 px-3 py-2">
          <dt class="text-xs text-muted-foreground">Comptes suivis</dt>
          <dd class="mt-0.5 text-[13px] font-medium text-foreground">
            {{ accountsCount }} compte{{ accountsCount > 1 ? 's' : '' }}
          </dd>
        </div>
        <div class="rounded-lg border border-border bg-muted/30 px-3 py-2">
          <dt class="text-xs text-muted-foreground">Dernière synchronisation</dt>
          <dd class="mt-0.5 text-[13px] font-medium text-foreground">{{ lastSyncLabel }}</dd>
        </div>
        <div class="rounded-lg border border-border bg-muted/30 px-3 py-2">
          <dt class="text-xs text-muted-foreground">Consentement</dt>
          <dd class="mt-0.5 text-[13px] font-medium text-foreground">{{ consentLabel }}</dd>
        </div>
      </dl>

      <p v-else class="mt-3 text-xs text-muted-foreground">
        {{ bankName }} · {{ accountsCount }} compte{{ accountsCount > 1 ? 's' : '' }} · {{ lastSyncLabel }}
      </p>

      <BankExpirationBanner
          v-if="expirationNotice"
          :notice="expirationNotice"
          :loading="reconnecting"
          class="mt-4"
          @reconnect="reconnect"
      />

      <div v-if="variant === 'full'" class="mt-4 flex flex-wrap items-center gap-2">
        <button
            type="button"
            class="btn btn-primary h-8 px-3 text-[13px]"
            :disabled="syncing || !canSync"
            @click="sync"
        >
          <Loader2 v-if="syncing" class="h-4 w-4 animate-spin" aria-hidden="true" />
          <RefreshCw v-else class="h-4 w-4" aria-hidden="true" />
          Synchroniser
        </button>
        <button
            type="button"
            class="btn btn-outline h-8 px-3 text-[13px]"
            :disabled="reconnecting"
            @click="reconnect"
        >
          <Link2 class="h-4 w-4" aria-hidden="true" />
          Reconnecter
        </button>
        <button
            type="button"
            class="btn btn-ghost h-8 px-3 text-[13px] text-negative hover:bg-destructive/10"
            :disabled="disconnecting"
            @click="disconnect"
        >
          <Unplug class="h-4 w-4" aria-hidden="true" />
          Déconnecter
        </button>
        <NuxtLink to="/bank-sync" class="btn btn-ghost h-8 px-3 text-[13px]">
          Gérer
          <ArrowUpRight class="h-4 w-4" aria-hidden="true" />
        </NuxtLink>
      </div>

      <div v-else class="mt-3 flex flex-wrap items-center gap-2">
        <NuxtLink to="/settings#connexion-bancaire" class="btn btn-outline h-8 px-3 text-[13px]">
          Gérer la connexion
        </NuxtLink>
        <NuxtLink to="/bank-sync" class="btn btn-ghost h-8 px-3 text-[13px]">
          Voir le parcours
          <ArrowUpRight class="h-4 w-4" aria-hidden="true" />
        </NuxtLink>
      </div>

      <p v-if="variant === 'full' && !canSync" class="mt-2 text-xs text-muted-foreground">
        La synchronisation reprend après une reconnexion de la banque.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Landmark, Link2, Loader2, RefreshCw, Unplug } from 'lucide-vue-next'
import Badge from '~/components/Badge.vue'
import BankExpirationBanner from '~/components/BankExpirationBanner.vue'
import { useBankConnection } from '~/composables/useBankConnection'

withDefaults(defineProps<{
    variant?: 'full' | 'compact'
}>(), {
    variant: 'full'
})

const {
    enabled,
    configured,
    connection,
    accountsCount,
    bankName,
    statusBadge,
    lastSyncLabel,
    consentLabel,
    expirationNotice,
    syncing,
    reconnecting,
    disconnecting,
    sync,
    reconnect,
    disconnect
} = useBankConnection()

const canSync = computed(() => connection.value?.status === 'active')
</script>
