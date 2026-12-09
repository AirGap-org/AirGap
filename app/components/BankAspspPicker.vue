<template>
  <div class="space-y-4">
    <div class="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
      <div>
        <label for="bank-country" class="mb-1 block text-[13px] font-medium text-foreground">Pays</label>
        <select id="bank-country" v-model="country" class="input-base">
          <option v-for="entry in BANK_COUNTRIES" :key="entry" :value="entry">
            {{ countryLabel(entry) }}
          </option>
        </select>
      </div>

      <div>
        <label for="bank-search" class="mb-1 block text-[13px] font-medium text-foreground">Rechercher une banque</label>
        <div class="relative">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
              id="bank-search"
              v-model="search"
              type="search"
              class="input-base pl-9"
              placeholder="Nom de votre banque"
              autocomplete="off"
          >
        </div>
      </div>
    </div>

    <div v-if="errorMessage" class="rounded-xl border border-negative/30 bg-negative/5 p-3 text-sm" role="alert">
      <p class="font-medium text-foreground">{{ errorMessage }}</p>
      <p v-if="errorAction" class="mt-0.5 text-[13px] text-muted-foreground">{{ errorAction }}</p>
      <button type="button" class="btn btn-outline mt-2 px-3 text-[13px]" @click="loadBanks">
        Réessayer
      </button>
    </div>

    <div v-if="pending" class="space-y-2" aria-live="polite">
      <div v-for="i in 4" :key="i" class="h-14 animate-pulse rounded-lg bg-muted" />
      <p class="sr-only">Chargement des banques…</p>
    </div>

    <template v-else-if="filteredBanks.length > 0">
      <div v-if="popularBanks.length > 0">
        <p class="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Banques populaires</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <button
              v-for="aspsp in popularBanks"
              :key="`popular-${aspsp.name}`"
              type="button"
              class="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left transition-colors hover:border-primary-400/60 disabled:cursor-wait disabled:opacity-60"
              :disabled="connecting !== null"
              @click="startConnection(aspsp)"
          >
            <span class="flex min-w-0 items-center gap-2">
              <Landmark class="h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
              <span class="truncate text-[13px] font-medium text-foreground">{{ aspsp.name }}</span>
            </span>
            <Loader2 v-if="connecting === aspsp.name" class="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <ChevronRight v-else class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div v-if="otherBanks.length > 0">
        <p class="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {{ popularBanks.length > 0 ? 'Toutes les banques' : 'Banques disponibles' }}
        </p>
        <div class="grid gap-2 sm:grid-cols-2">
          <button
              v-for="aspsp in otherBanks"
              :key="aspsp.name"
              type="button"
              class="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left transition-colors hover:border-primary-400/60 disabled:cursor-wait disabled:opacity-60"
              :disabled="connecting !== null"
              @click="startConnection(aspsp)"
          >
            <span class="flex min-w-0 items-center gap-2">
              <Landmark class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span class="truncate text-[13px] font-medium text-foreground">{{ aspsp.name }}</span>
              <span v-if="aspsp.beta" class="rounded-full border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Bêta</span>
            </span>
            <Loader2 v-if="connecting === aspsp.name" class="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <ChevronRight v-else class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </div>
      </div>
    </template>

    <EmptyState
        v-else-if="!pending"
        :icon="Landmark"
        title="Aucune banque trouvée"
        description="Vérifiez l’orthographe ou changez de pays. Enable Banking couvre un nombre croissant de banques."
    >
      <button type="button" class="btn btn-outline mt-1 px-3 text-[13px]" @click="search = ''; country = BANK_DEFAULT_COUNTRY">
        Réinitialiser la recherche
      </button>
    </EmptyState>

    <div class="rounded-xl border border-border bg-muted/40 p-3 text-[13px] text-muted-foreground">
      <p class="font-medium text-foreground">Votre banque n’est pas dans la liste ?</p>
      <p class="mt-0.5">
        Elle n’est peut-être pas encore couverte par Enable Banking. Vous pouvez continuer avec l’import CSV,
        sans perdre vos données.
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        <NuxtLink to="/transactions" class="btn btn-outline px-3 text-[13px]">
          <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
          Importer un CSV
        </NuxtLink>
        <a
            href="https://enablebanking.com"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-ghost px-3 text-[13px]"
        >
          Voir les banques couvertes
          <ExternalLink class="h-4 w-4" aria-hidden="true" />
          <span class="sr-only">(nouvel onglet)</span>
        </a>
      </div>
    </div>

    <p class="sr-only" aria-live="polite">{{ liveMessage }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Search
} from 'lucide-vue-next'
import {
  BANK_COUNTRIES,
  BANK_DEFAULT_COUNTRY,
  isPopularBankName,
  type BankAspsp,
  type BankCountry
} from '~~/shared/bank'
import { filterBankAspsps } from '~/lib/bankMapping'

type AspspsResponse = {
  aspsps?: BankAspsp[]
}

type ConnectResponse = {
  url?: string
}

const emit = defineEmits<{
  error: [message: string | null]
}>()

const COUNTRY_LABELS: Record<string, string> = {
  FR: 'France',
  BE: 'Belgique',
  DE: 'Allemagne',
  ES: 'Espagne',
  IT: 'Italie',
  LU: 'Luxembourg',
  NL: 'Pays-Bas',
  PT: 'Portugal',
  IE: 'Irlande',
  AT: 'Autriche',
  FI: 'Finlande'
}

const countryLabel = (code: string): string => COUNTRY_LABELS[code] ?? code

const country = ref<BankCountry>(BANK_DEFAULT_COUNTRY)
const search = ref('')
const aspsps = ref<BankAspsp[]>([])
const pending = ref(false)
const errorMessage = ref<string | null>(null)
const errorAction = ref<string | null>(null)
const connecting = ref<string | null>(null)

const filteredBanks = computed(() => filterBankAspsps(aspsps.value, search.value))
const popularBanks = computed(() => filteredBanks.value.filter((aspsp) => isPopularBankName(aspsp.name)))
const otherBanks = computed(() => filteredBanks.value.filter((aspsp) => !isPopularBankName(aspsp.name)))

const liveMessage = computed(() => {
  if (pending.value) return 'Chargement des banques disponibles.'
  if (connecting.value) return `Connexion à ${connecting.value} en cours.`
  if (errorMessage.value) return errorMessage.value

  return `${filteredBanks.value.length} banque${filteredBanks.value.length > 1 ? 's' : ''} disponible${filteredBanks.value.length > 1 ? 's' : ''}.`
})

const getErrorPayload = (error: unknown): { message?: string, action?: string } => {
  const data = (error as { data?: { message?: string, action?: string } })?.data

  return {
    message: data?.message,
    action: data?.action
  }
}

const loadBanks = async (): Promise<void> => {
  pending.value = true
  errorMessage.value = null
  errorAction.value = null

  try {
    const response = await $fetch<AspspsResponse>('/api/bank/enablebanking/aspsps', {
      query: { country: country.value }
    })

    aspsps.value = response.aspsps ?? []
  } catch (error) {
    const payload = getErrorPayload(error)
    errorMessage.value = payload.message ?? 'Impossible de charger les banques pour le moment.'
    errorAction.value = payload.action ?? null
    emit('error', errorMessage.value)
  } finally {
    pending.value = false
  }
}

const startConnection = async (aspsp: BankAspsp): Promise<void> => {
  if (connecting.value) return

  connecting.value = aspsp.name
  errorMessage.value = null
  errorAction.value = null
  emit('error', null)

  try {
    const response = await $fetch<ConnectResponse>('/api/bank/enablebanking/connect', {
      method: 'POST',
      body: {
        aspspName: aspsp.name,
        aspspCountry: aspsp.country
      }
    })

    if (!response.url) {
      throw new Error('URL de consentement absente')
    }

    // Redirection dans le même onglet : le retour se fait sur /bank-sync?step=mapping.
    window.location.assign(response.url)
  } catch (error) {
    const payload = getErrorPayload(error)
    errorMessage.value = payload.message ?? 'Impossible de démarrer la connexion bancaire.'
    errorAction.value = payload.action ?? null
    connecting.value = null
    emit('error', errorMessage.value)
  }
}

watch(country, () => {
  void loadBanks()
})

onMounted(() => {
  void loadBanks()
})

defineExpose({ loadBanks })
</script>
