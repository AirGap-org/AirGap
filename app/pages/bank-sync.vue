<template>
  <div>
    <PageHeader
        title="Connexion bancaire"
        description="Importez vos comptes et transactions sans ressaisie. Optionnel et réversible."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="helpOpen = true">
          <CircleHelp class="h-4 w-4" aria-hidden="true" />
          Aide
        </button>
        <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="resumeLater">
          Reprendre plus tard
        </button>
      </template>
    </PageHeader>

    <EmptyState
        v-if="error"
        :icon="Database"
        title="Connexion bancaire indisponible"
        description="Cette fonctionnalité n’est pas activée sur cette instance. L’import CSV reste disponible."
    >
      <NuxtLink to="/transactions" class="btn btn-primary mt-2">Importer un CSV</NuxtLink>
    </EmptyState>

    <div v-else class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <div class="space-y-4">
        <div
            v-if="showResumeBanner"
            class="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p class="text-[13px] font-medium text-foreground">Reprendre la configuration</p>
            <p class="mt-0.5 text-sm text-muted-foreground">
              Votre progression est enregistrée localement. Reprenez à l’étape
              « {{ resumeMeta.shortLabel }} ».
            </p>
          </div>
          <button type="button" class="btn btn-outline px-3 text-[13px]" @click="resumeConfiguration">
            Reprendre
          </button>
        </div>

        <div
            v-if="modeNotice"
            class="rounded-xl border border-border bg-muted/50 px-4 py-3 text-[13px] text-muted-foreground"
        >
          {{ modeNotice }}
        </div>

        <div
            v-if="errorMessage"
            class="rounded-xl border border-negative/30 bg-negative/5 px-4 py-3 text-sm text-foreground"
            role="alert"
        >
          <p class="font-medium">La connexion n’a pas abouti</p>
          <p class="mt-0.5 text-muted-foreground">{{ errorMessage }}</p>
          <button type="button" class="btn btn-outline mt-2 px-3 text-[13px]" @click="clearError">
            Réessayer
          </button>
        </div>

        <BankWizardStepper :current="currentStep" :state="serverState" @select="goTo" />

        <section class="card p-5" aria-live="polite">
          <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {{ currentStep === 'mapping' ? 'Finalisation' : `Étape ${stepNumber} sur ${totalSteps}` }}
          </p>
          <h2
              ref="stepHeading"
              tabindex="-1"
              class="mt-1 text-lg font-semibold tracking-tight text-foreground outline-none"
          >
            {{ metadata.label }}
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">{{ metadata.description }}</p>

          <div class="mt-4 space-y-4 text-sm">
            <template v-if="currentStep === 'account'">
              <ul class="space-y-2 text-muted-foreground">
                <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Une adresse email valide.</li>
                <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Environ deux minutes.</li>
                <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Aucun identifiant bancaire à saisir dans AirGap.</li>
              </ul>
              <p class="rounded-lg border border-border bg-muted/40 p-3 text-[13px] text-muted-foreground">
                Enable Banking est gratuit pour un usage personnel. AirGap ne facture aucun abonnement et ne conserve
                aucun contrat bancaire côté opérateur.
              </p>
              <a href="https://enablebanking.com" target="_blank" rel="noopener noreferrer" class="btn btn-primary px-3 text-[13px]">
                Ouvrir Enable Banking
                <ExternalLink class="h-4 w-4" aria-hidden="true" />
                <span class="sr-only">(nouvel onglet)</span>
              </a>
            </template>

            <template v-else-if="currentStep === 'application'">
              <p class="text-muted-foreground">
                Créez une application dans la console Enable Banking, puis reportez-y exactement ces valeurs.
              </p>
              <div class="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
                <div>
                  <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">URL de retour</p>
                  <div class="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <code class="break-all rounded bg-card px-2 py-1 text-[13px] text-foreground">{{ redirectUrl }}</code>
                    <CopyButton :value="redirectUrl" label="Copier l’URL" />
                  </div>
                </div>
                <p class="text-[13px] text-muted-foreground">
                  Activez le service AIS (lecture des comptes) et gardez l’application en environnement
                  {{ environmentLabel }}.
                </p>
              </div>
              <p class="text-[13px] text-muted-foreground">
                AirGap enregistre ensuite votre App ID et chiffre la clé privée : aucun secret n’est affiché ni
                conservé en clair.
              </p>
            </template>

            <template v-else-if="currentStep === 'activation'">
              <p class="text-muted-foreground">
                Dans la console Enable Banking, ouvrez votre application puis « Activate by linking accounts ».
                Sélectionnez au moins un compte. C’est cette autorisation qui rend la lecture possible.
              </p>
              <ul class="space-y-2 text-muted-foreground">
                <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> L’application est active.</li>
                <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Le service AIS est coché.</li>
                <li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" /> Au moins un compte est lié.</li>
              </ul>
              <a href="https://enablebanking.com" target="_blank" rel="noopener noreferrer" class="btn btn-outline px-3 text-[13px]">
                Ouvrir la console
                <ExternalLink class="h-4 w-4" aria-hidden="true" />
                <span class="sr-only">(nouvel onglet)</span>
              </a>
            </template>

            <template v-else-if="currentStep === 'verification'">
              <p class="text-muted-foreground">
                AirGap vérifie la clé, l’environnement, l’URL de retour, l’état de l’application et le service AIS.
              </p>
              <button
                  type="button"
                  class="btn btn-primary px-3 text-[13px]"
                  :disabled="verifying"
                  @click="verifyApplication"
              >
                <Loader2 v-if="verifying" class="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <ShieldCheck v-else class="h-4 w-4" aria-hidden="true" />
                {{ verifying ? 'Vérification…' : 'Vérifier ma configuration' }}
              </button>
              <p v-if="verifyError" class="text-[13px] text-negative" role="alert">{{ verifyError }}</p>
              <ul v-if="verification" class="space-y-1.5">
                <li
                    v-for="check in verification.checks"
                    :key="check.id"
                    class="flex items-start gap-2 text-[13px]"
                >
                  <Check v-if="check.ok" class="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" />
                  <X v-else class="mt-0.5 h-4 w-4 shrink-0 text-negative" aria-hidden="true" />
                  <span>
                    <span class="font-medium text-foreground">{{ check.label }}</span>
                    <span v-if="!check.ok && check.message" class="block text-muted-foreground">{{ check.message }}</span>
                    <span v-if="!check.ok && check.action" class="block text-muted-foreground">{{ check.action }}</span>
                  </span>
                </li>
              </ul>
            </template>

            <template v-else-if="currentStep === 'bank'">
              <p class="text-muted-foreground">
                La sélection de votre banque et l’autorisation PSD2 se déroulent dans le même onglet. Vous serez
                ramené ici pour choisir les comptes à importer.
              </p>
              <p class="rounded-lg border border-border bg-muted/40 p-3 text-[13px] text-muted-foreground">
                Aucun compte n’est partagé sans votre accord explicite. Vous pourrez déconnecter la banque et
                conserver les transactions déjà importées.
              </p>
              <NuxtLink to="/transactions" class="btn btn-outline px-3 text-[13px]">
                <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
                Importer un CSV à la place
              </NuxtLink>
            </template>

            <template v-else-if="currentStep === 'mapping'">
              <div class="flex items-start gap-3 rounded-lg border border-positive/30 bg-positive/5 p-3">
                <Check class="mt-0.5 h-5 w-5 shrink-0 text-positive" aria-hidden="true" />
                <div>
                  <p class="font-medium text-foreground">Votre banque est connectée</p>
                  <p class="mt-0.5 text-[13px] text-muted-foreground">
                    {{ accountsCount }} compte{{ accountsCount > 1 ? 's' : '' }} partagé{{ accountsCount > 1 ? 's' : '' }}
                    par votre banque. Vous pouvez maintenant choisir les comptes à importer.
                  </p>
                </div>
              </div>
              <NuxtLink to="/accounts" class="btn btn-primary px-3 text-[13px]">
                Voir mes comptes
                <ArrowRight class="h-4 w-4" aria-hidden="true" />
              </NuxtLink>
            </template>

            <p v-else class="text-muted-foreground">Étape inconnue. Revenez à la première étape.</p>
          </div>

          <div v-if="currentStep !== 'mapping'" class="mt-5 flex flex-wrap items-center gap-2">
            <button
                v-if="previousStep"
                type="button"
                class="btn btn-outline px-3 text-[13px]"
                @click="goTo(previousStep)"
            >
              <ArrowLeft class="h-4 w-4" aria-hidden="true" />
              Retour
            </button>
            <button
                v-if="nextStep"
                type="button"
                class="btn btn-primary px-3 text-[13px]"
                :disabled="!canContinue"
                @click="goTo(nextStep)"
            >
              Continuer
              <ArrowRight class="h-4 w-4" aria-hidden="true" />
            </button>
            <p v-if="nextStep && !canContinue" class="text-[13px] text-muted-foreground">
              <Lock class="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Vérifiez la configuration pour continuer.
            </p>
          </div>
        </section>

        <section class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Vos garanties</h2>
          <ul class="mt-3 grid gap-2 text-[13px] text-muted-foreground sm:grid-cols-2">
            <li class="flex gap-2"><ShieldCheck class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> Lecture seule : aucun paiement possible.</li>
            <li class="flex gap-2"><Lock class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> Clé privée chiffrée dans votre base.</li>
            <li class="flex gap-2"><Database class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> Données conservées chez vous.</li>
            <li class="flex gap-2"><Undo2 class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" /> Déconnexion possible à tout moment.</li>
          </ul>
        </section>
      </div>

      <aside class="space-y-4">
        <div class="card p-4">
          <p class="text-[13px] font-medium text-foreground">Durée estimée</p>
          <p class="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock class="h-4 w-4" aria-hidden="true" />
            {{ remainingMinutes }} min restantes sur {{ totalMinutes }}.
          </p>
        </div>

        <div class="card p-4">
          <p class="text-[13px] font-medium text-foreground">Pas le temps maintenant ?</p>
          <p class="mt-1 text-[13px] text-muted-foreground">
            Votre étape est mémorisée sur cet appareil. L’import CSV reste disponible sans configuration.
          </p>
          <NuxtLink to="/transactions" class="btn btn-outline mt-2 px-3 text-[13px]">
            <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
            Importer un CSV
          </NuxtLink>
        </div>

        <div class="card p-4">
          <p class="text-[13px] font-medium text-foreground">Besoin d’aide ?</p>
          <button type="button" class="btn btn-ghost mt-2 px-3 text-[13px]" @click="helpOpen = true">
            <CircleHelp class="h-4 w-4" aria-hidden="true" />
            Ouvrir l’aide
          </button>
        </div>
      </aside>
    </div>

    <div class="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <button type="button" class="underline decoration-dotted underline-offset-2" @click="setMode('expert')">
        Mode expert
      </button>
      <span aria-hidden="true">·</span>
      <button type="button" class="underline decoration-dotted underline-offset-2" @click="setMode('demo')">
        Mode démo
      </button>
    </div>

    <BankHelpPanel v-model="helpOpen" />

    <p class="sr-only" aria-live="polite">{{ liveMessage }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleHelp,
  Clock,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Lock,
  ShieldCheck,
  Undo2,
  X,
} from 'lucide-vue-next'
import {
  BANK_WIZARD_STEP_META,
  BANK_WIZARD_STORAGE_KEY,
  BANK_WIZARD_TOTAL_MINUTES,
  canAccessBankWizardStep,
  getBankWizardErrorMessage,
  getBankWizardMeta,
  getBankWizardRemainingMinutes,
  getNextBankWizardStep,
  getPreviousBankWizardStep,
  parseStoredBankWizardStep,
  resolveBankWizardStep,
} from '~/lib/bankWizard'
import type { BankWizardServerState, BankWizardViewStep } from '~/lib/bankWizard'
import { useToast } from '~/composables/useToast'
import { BANK_CALLBACK_PATH, BANK_UI_ERROR_PARAM, BANK_UI_STEP_PARAM } from '~~/shared/bank'
import type { BankWizardStep } from '~~/shared/bank'

definePageMeta({ middleware: ['authenticated'] })
useHead({ title: 'Connexion bancaire' })

type BankStatusResponse = {
  configured: boolean
  connection?: { status?: string | null; appName?: string | null; environment?: string | null } | null
  accountsCount?: number
}

type VerificationCheck = {
  id: string
  label: string
  ok: boolean
  message?: string
  action?: string
}

type VerificationResponse = {
  ok: boolean
  checks: VerificationCheck[]
}

const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()
const { show } = useToast()

const { data, error, refresh } = await useAsyncData(
    'bank-status',
    () => requestFetch<BankStatusResponse>('/api/bank/enablebanking/status'),
)

const serverState = computed<BankWizardServerState>(() => ({
  configured: Boolean(data.value?.configured),
  connectionStatus: data.value?.connection?.status ?? null,
  accountsCount: data.value?.accountsCount ?? 0,
}))

const storedStep = ref<BankWizardStep | null>(null)
const currentStep = ref<BankWizardViewStep>(
    resolveBankWizardStep(serverState.value, { requested: route.query[BANK_UI_STEP_PARAM] }),
)
const helpOpen = ref(false)
const verifying = ref(false)
const verification = ref<VerificationResponse | null>(null)
const verifyError = ref<string | null>(null)
const stepHeading = ref<HTMLElement | null>(null)
const hasNavigated = ref(false)

const metadata = computed(() => getBankWizardMeta(
    currentStep.value === 'mapping' ? 'bank' : currentStep.value,
))
const stepNumber = computed(() => Math.max(1, BANK_WIZARD_STEP_META.findIndex((step) => step.id === currentStep.value) + 1))
const totalSteps = BANK_WIZARD_STEP_META.length
const accountsCount = computed(() => serverState.value.accountsCount ?? 0)
const nextStep = computed(() => getNextBankWizardStep(currentStep.value))
const previousStep = computed(() => getPreviousBankWizardStep(currentStep.value))
const canContinue = computed(() => Boolean(
    nextStep.value && canAccessBankWizardStep(nextStep.value, serverState.value),
))
const remainingMinutes = computed(() => getBankWizardRemainingMinutes(currentStep.value))
const totalMinutes = BANK_WIZARD_TOTAL_MINUTES
const environmentLabel = computed(() => data.value?.connection?.environment === 'PRODUCTION' ? 'Production' : 'Sandbox')
const redirectUrl = ref(BANK_CALLBACK_PATH)

const errorCode = computed(() => {
  const value = route.query[BANK_UI_ERROR_PARAM]

  return typeof value === 'string' ? value : null
})
const errorMessage = computed(() => getBankWizardErrorMessage(errorCode.value))

const modeNotice = computed(() => {
  if (route.query.mode === 'expert') {
    return 'Mode expert : l’enregistrement de la clé privée .pem sera proposé dans l’écran de configuration.'
  }

  if (route.query.mode === 'demo') {
    return 'Mode démo : aucune banque réelle n’est contactée. Utilisez l’import CSV pour découvrir AirGap.'
  }

  return null
})

const resumeStep = computed(() => resolveBankWizardStep(serverState.value, { stored: storedStep.value }))
const resumeMeta = computed(() => getBankWizardMeta(resumeStep.value === 'mapping' ? 'bank' : resumeStep.value))
const showResumeBanner = computed(() => (
    currentStep.value !== 'mapping'
    && resumeStep.value !== 'mapping'
    && resumeStep.value !== currentStep.value
    && (storedStep.value !== null || (serverState.value.configured && serverState.value.connectionStatus !== 'active'))
))
const liveMessage = computed(() => (
    currentStep.value === 'mapping'
        ? 'Finalisation de la connexion bancaire.'
        : `Étape ${stepNumber.value} sur ${totalSteps} : ${metadata.value.label}.`
))

const persistStep = (step: BankWizardViewStep): void => {
  if (!import.meta.client || step === 'mapping') return

  localStorage.setItem(BANK_WIZARD_STORAGE_KEY, step)
}

const focusHeading = async (): Promise<void> => {
  if (!hasNavigated.value) return

  await nextTick()
  stepHeading.value?.focus()
}

const goTo = (step: BankWizardViewStep): void => {
  if (step !== 'mapping' && !canAccessBankWizardStep(step, serverState.value)) return

  currentStep.value = step
  storedStep.value = step === 'mapping' ? storedStep.value : step
  persistStep(step)
  hasNavigated.value = true
  void router.replace({
    query: {
      ...route.query,
      [BANK_UI_STEP_PARAM]: step,
      [BANK_UI_ERROR_PARAM]: undefined,
    },
  })
  void focusHeading()
}

const resumeConfiguration = (): void => {
  if (resumeStep.value === 'mapping') return
  goTo(resumeStep.value)
}

const resumeLater = async (): Promise<void> => {
  persistStep(currentStep.value)
  show('Progression enregistrée sur cet appareil.', { tone: 'positive' })
  await navigateTo('/accounts')
}

const clearError = (): void => {
  void router.replace({
    query: {
      ...route.query,
      [BANK_UI_ERROR_PARAM]: undefined,
    },
  })
}

const setMode = (mode: 'expert' | 'demo'): void => {
  void router.replace({ query: { ...route.query, mode } })
}

const verifyApplication = async (): Promise<void> => {
  verifying.value = true
  verifyError.value = null

  try {
    verification.value = await $fetch<VerificationResponse>('/api/bank/enablebanking/verify', {
      method: 'POST',
      body: {},
    })
    await refresh()

    if (verification.value.ok) {
      show('Configuration vérifiée', { tone: 'positive' })
      goTo('bank')
    } else {
      const failing = verification.value.checks.find((check) => !check.ok)
      show(failing?.message ?? 'La vérification a échoué.', { tone: 'negative' })
    }
  } catch (caught) {
    const payload = caught as { data?: { data?: { message?: string }, message?: string } }
    verifyError.value = payload.data?.data?.message
        ?? payload.data?.message
        ?? 'Vérification impossible. Réessayez dans quelques instants.'
  } finally {
    verifying.value = false
  }
}

onMounted(() => {
  redirectUrl.value = new URL(BANK_CALLBACK_PATH, window.location.origin).toString()

  const stored = parseStoredBankWizardStep(localStorage.getItem(BANK_WIZARD_STORAGE_KEY))
  storedStep.value = stored
  const resolved = resolveBankWizardStep(serverState.value, {
    requested: route.query[BANK_UI_STEP_PARAM],
    stored,
  })

  if (resolved !== currentStep.value) {
    currentStep.value = resolved
  }
})

watch(
    () => route.query[BANK_UI_STEP_PARAM],
    (value) => {
      const resolved = resolveBankWizardStep(serverState.value, {
        requested: value,
        stored: storedStep.value,
      })

      if (resolved !== currentStep.value) {
        currentStep.value = resolved
        hasNavigated.value = true
        void focusHeading()
      }
    },
)

watch(serverState, (state) => {
  if (currentStep.value === 'mapping') return

  if (!canAccessBankWizardStep(currentStep.value, state)) {
    currentStep.value = resolveBankWizardStep(state, { stored: storedStep.value })
  }
})
</script>
