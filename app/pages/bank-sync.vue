<template>
  <div>
    <PageHeader
        title="Connexion bancaire"
        description="Importez vos comptes et transactions sans ressaisie. Optionnel et réversible."
    >
      <template #actions>
        <template v-if="!bankUnavailable">
          <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="helpOpen = true">
            <CircleHelp class="h-4 w-4" aria-hidden="true" />
            Aide
          </button>
          <button type="button" class="btn btn-ghost px-3 text-[13px]" @click="resumeLater">
            Reprendre plus tard
          </button>
        </template>
      </template>
    </PageHeader>

    <EmptyState
        v-if="bankUnavailable"
        :icon="Database"
        title="Connexion bancaire indisponible"
        description="Cette fonctionnalité n’est pas activée sur cette instance. L’import CSV reste disponible."
    >
      <NuxtLink to="/transactions" class="btn btn-primary mt-2">Importer un CSV</NuxtLink>
    </EmptyState>

    <div v-else class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <BankBetaBanner class="lg:col-span-2" />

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
              <label class="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-[13px] text-foreground">
                <input v-model="accountCreated" type="checkbox" class="mt-0.5 h-4 w-4 cursor-pointer accent-primary">
                <span>J’ai créé mon compte Enable Banking et je suis prêt à configurer mon application.</span>
              </label>
            </template>

            <template v-else-if="currentStep === 'application'">
              <p class="text-muted-foreground">
                Créez une application dans la console Enable Banking, puis reportez-y l’URL de retour ci-dessous.
                AirGap génère ensuite le certificat et chiffre la clé privée.
              </p>

              <form class="space-y-4" @submit.prevent="saveCredentials">
                <div class="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label for="bank-app-id" class="mb-1 block text-[13px] font-medium text-foreground">App ID</label>
                    <div class="flex gap-2">
                      <input
                          id="bank-app-id"
                          v-model="appId"
                          type="text"
                          class="input-base min-w-0"
                          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                          autocomplete="off"
                          spellcheck="false"
                          :aria-invalid="Boolean(appIdError)"
                          :aria-describedby="appIdError ? 'bank-app-id-error' : undefined"
                      >
                      <button type="button" class="btn btn-outline shrink-0 px-3 text-[13px]" :disabled="pasting" @click="pasteAppId">
                        Coller
                      </button>
                    </div>
                    <p v-if="appIdError" id="bank-app-id-error" class="mt-1 text-xs text-negative">{{ appIdError }}</p>
                  </div>

                  <div>
                    <label for="bank-environment" class="mb-1 block text-[13px] font-medium text-foreground">Environnement</label>
                    <select id="bank-environment" v-model="environment" class="input-base">
                      <option value="SANDBOX">Sandbox (test)</option>
                      <option value="PRODUCTION">Production</option>
                    </select>
                  </div>
                </div>

                <div class="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                  <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div class="min-w-0">
                      <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">URL de retour</p>
                      <code class="mt-1 block break-all text-[13px] text-foreground">{{ redirectUrl }}</code>
                    </div>
                    <CopyButton :value="redirectUrl" label="Copier l’URL" />
                  </div>
                  <p class="text-[13px] text-muted-foreground">
                    Elle doit être identique, au caractère près, dans les redirect_urls de votre application.
                    Activez le service AIS (lecture des comptes).
                  </p>
                </div>

                <div v-if="certificatePem" class="space-y-2 rounded-lg border border-border p-3">
                  <p class="text-[13px] font-medium text-foreground">Certificat public généré</p>
                  <p class="text-[13px] text-muted-foreground">
                    Copiez ce certificat dans Enable Banking. Il reste disponible ici, sans la clé privée.
                  </p>
                  <pre class="max-h-40 overflow-auto rounded bg-muted/50 p-2 text-xs leading-relaxed text-foreground">{{ certificatePem }}</pre>
                  <CopyButton :value="certificatePem" label="Copier le certificat" />
                </div>

                <p v-if="serverState.configured && !certificatePem" class="text-[13px] text-muted-foreground">
                  Application enregistrée en mode expert : le certificat est fourni par vos soins.
                </p>

                <p v-if="credentialsError" class="rounded-lg border border-negative/30 bg-negative/5 p-3 text-[13px] text-foreground" role="alert">
                  {{ credentialsError }}
                </p>

                <div class="flex flex-wrap items-center gap-2">
                  <button type="submit" class="btn btn-primary px-3 text-[13px]" :disabled="savingCredentials">
                    <Loader2 v-if="savingCredentials" class="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    <ShieldCheck v-else class="h-4 w-4" aria-hidden="true" />
                    {{ savingCredentials ? 'Enregistrement…' : (serverState.configured ? 'Mettre à jour l’application' : 'Enregistrer l’application') }}
                  </button>
                  <span v-if="serverState.configured" class="inline-flex items-center gap-1 text-[13px] text-positive">
                    <Check class="h-4 w-4" aria-hidden="true" />
                    Configuration enregistrée
                  </span>
                </div>

                <div class="border-t border-border pt-3">
                  <button
                      v-if="keyMode === 'assisted'"
                      type="button"
                      class="text-[13px] text-muted-foreground underline decoration-dotted underline-offset-2"
                      @click="keyMode = 'expert'"
                  >
                    J’ai déjà une clé privée (.pem) — mode expert
                  </button>
                  <div v-else class="space-y-2">
                    <label for="bank-private-key" class="block text-[13px] font-medium text-foreground">Clé privée .pem</label>
                    <textarea
                        id="bank-private-key"
                        v-model="privateKeyPem"
                        rows="4"
                        class="input-base font-mono text-xs"
                        placeholder="-----BEGIN PRIVATE KEY-----"
                        spellcheck="false"
                    />
                    <p class="text-xs text-muted-foreground">
                      La clé est chiffrée avant persistance et n’apparaît jamais dans les réponses API.
                    </p>
                    <button
                        type="button"
                        class="text-[13px] text-muted-foreground underline decoration-dotted underline-offset-2"
                        @click="keyMode = 'assisted'; privateKeyPem = ''"
                    >
                      Revenir au certificat généré par AirGap
                    </button>
                  </div>
                </div>
              </form>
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
              <label class="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-[13px] text-foreground">
                <input v-model="accountsLinked" type="checkbox" class="mt-0.5 h-4 w-4 cursor-pointer accent-primary">
                <span>J’ai lié au moins un compte dans Enable Banking (« Activate by linking accounts »).</span>
              </label>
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
                Choisissez votre banque : l’autorisation PSD2 se déroule dans le même onglet. Vous serez ramené
                ici pour choisir les comptes à importer.
              </p>
              <p class="rounded-lg border border-border bg-muted/40 p-3 text-[13px] text-muted-foreground">
                Aucun compte n’est partagé sans votre accord explicite. Vous pourrez déconnecter la banque et
                conserver les transactions déjà importées.
              </p>
              <BankAspspPicker />
            </template>

            <template v-else-if="currentStep === 'mapping'">
              <BankMappingStep
                  @change-bank="goTo('bank')"
                  @imported="refreshStatus"
              />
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
              {{ continueHint }}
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

    <div
        v-if="!bankUnavailable"
        class="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
    >
      <button type="button" class="underline decoration-dotted underline-offset-2" @click="setMode('expert')">
        Mode expert
      </button>
      <span aria-hidden="true">·</span>
      <button type="button" class="underline decoration-dotted underline-offset-2" @click="setMode('demo')">
        Mode démo
      </button>
    </div>

    <BankHelpPanel v-model="helpOpen" :diagnostic="diagnostic" />

    <p v-if="!bankUnavailable" class="sr-only" aria-live="polite">{{ liveMessage }}</p>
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
  BANK_WIZARD_ACCOUNT_CREATED_KEY,
  BANK_WIZARD_ACCOUNTS_LINKED_KEY,
  BANK_WIZARD_STEP_META,
  BANK_WIZARD_STORAGE_KEY,
  BANK_WIZARD_TOTAL_MINUTES,
  buildBankRedirectUrl,
  canAccessBankWizardStep,
  getBankAppIdError,
  getBankWizardErrorMessage,
  getBankWizardMeta,
  getBankWizardRemainingMinutes,
  getNextBankWizardStep,
  getPreviousBankWizardStep,
  isValidBankAppId,
  parseStoredBankWizardStep,
  resolveBankWizardStep,
} from '~/lib/bankWizard'
import type { BankWizardServerState, BankWizardViewStep } from '~/lib/bankWizard'
import { buildBankDiagnostic } from '~/lib/bankDiagnostics'
import { useToast } from '~/composables/useToast'
import { BANK_UI_ERROR_PARAM, BANK_UI_STEP_PARAM } from '~~/shared/bank'
import type { BankWizardStep } from '~~/shared/bank'

definePageMeta({ middleware: ['authenticated'] })
useHead({ title: 'Connexion bancaire' })

type BankStatusResponse = {
  configured: boolean
  connection?: {
    appId?: string
    status?: string | null
    appName?: string | null
    environment?: string | null
    certificatePem?: string | null
  } | null
  accountsCount?: number
  lastSyncAt?: string | null
  consentValidUntil?: string | null
  consentStatus?: string | null
  bankName?: string | null
}

type CredentialsResponse = {
  success: boolean
  mode: 'assisted' | 'expert'
  certificatePem: string | null
  connection: {
    appId: string
    environment: string
    status: string
    certificatePem: string | null
  }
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
const runtimeConfig = useRuntimeConfig()
const { show } = useToast()

const bankEnabled = useBankSyncEnabled()

const { data, error, refresh } = await useAsyncData(
    'bank-status',
    () => bankEnabled
        ? requestFetch<BankStatusResponse>('/api/bank/enablebanking/status?source=wizard')
        : Promise.resolve(null),
)

const bankUnavailable = computed(() => !bankEnabled || Boolean(error.value))

const refreshStatus = (): void => {
  void refresh()
}

const serverState = computed<BankWizardServerState>(() => ({
  configured: Boolean(data.value?.configured),
  connectionStatus: data.value?.connection?.status ?? null,
  accountsCount: data.value?.accountsCount ?? 0,
}))

const diagnostic = computed(() => {
  const errorParam = route.query[BANK_UI_ERROR_PARAM]
  const errorCode = typeof errorParam === 'string' ? errorParam : null

  return buildBankDiagnostic({
    enabled: bankEnabled,
    configured: serverState.value.configured,
    connectionStatus: serverState.value.connectionStatus,
    environment: data.value?.connection?.environment ?? null,
    bankName: data.value?.bankName ?? data.value?.connection?.appName ?? null,
    accountsCount: serverState.value.accountsCount ?? 0,
    consentStatus: data.value?.consentStatus ?? null,
    consentValidUntil: data.value?.consentValidUntil ?? null,
    lastSyncAt: data.value?.lastSyncAt ?? null,
    errorCode,
  })
})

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

// Formulaire de configuration (étape 2) et cases locales des étapes 1 et 3.
const accountCreated = ref(false)
const accountsLinked = ref(false)
const appId = ref('')
const environment = ref<'SANDBOX' | 'PRODUCTION'>('SANDBOX')
const keyMode = ref<'assisted' | 'expert'>('assisted')
const privateKeyPem = ref('')
const certificatePem = ref<string | null>(null)
const savingCredentials = ref(false)
const credentialsError = ref<string | null>(null)
const appIdError = ref<string | null>(null)
const pasting = ref(false)

const metadata = computed(() => getBankWizardMeta(
    currentStep.value === 'mapping' ? 'bank' : currentStep.value,
))
const stepNumber = computed(() => Math.max(1, BANK_WIZARD_STEP_META.findIndex((step) => step.id === currentStep.value) + 1))
const totalSteps = BANK_WIZARD_STEP_META.length
const nextStep = computed(() => getNextBankWizardStep(currentStep.value))
const previousStep = computed(() => getPreviousBankWizardStep(currentStep.value))
const stepGateOpen = computed(() => {
  if (currentStep.value === 'account') return accountCreated.value
  if (currentStep.value === 'application') return serverState.value.configured
  if (currentStep.value === 'activation') return accountsLinked.value

  return true
})
const canContinue = computed(() => Boolean(
    nextStep.value
    && stepGateOpen.value
    && canAccessBankWizardStep(nextStep.value, serverState.value),
))
const continueHint = computed(() => {
  if (currentStep.value === 'account') return 'Cochez la case pour continuer.'
  if (currentStep.value === 'application') return 'Enregistrez votre application pour continuer.'
  if (currentStep.value === 'activation') return 'Cochez la case pour continuer.'

  return 'Vérifiez la configuration pour continuer.'
})
const remainingMinutes = computed(() => getBankWizardRemainingMinutes(currentStep.value))
const totalMinutes = BANK_WIZARD_TOTAL_MINUTES

const configuredAppUrl = String(
    (runtimeConfig.public as { appUrl?: unknown }).appUrl ?? ''
).trim()

const redirectUrl = ref(buildBankRedirectUrl(configuredAppUrl))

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

const extractApiError = (caught: unknown): string => {
  const payload = caught as {
    data?: { data?: { message?: string, action?: string }, message?: string }
  }
  const detail = payload.data?.data

  return [detail?.message ?? payload.data?.message, detail?.action]
      .filter((value): value is string => Boolean(value))
      .join(' ')
      || 'Enregistrement impossible. Vérifiez les informations puis réessayez.'
}

const pasteAppId = async (): Promise<void> => {
  pasting.value = true

  try {
    const text = (await navigator.clipboard.readText()).trim()

    if (!text) {
      show('Le presse-papiers est vide.', { tone: 'negative' })
      return
    }

    appId.value = text
    appIdError.value = null
  } catch {
    show('Impossible de lire le presse-papiers. Collez avec Ctrl+V.', { tone: 'negative' })
  } finally {
    pasting.value = false
  }
}

const saveCredentials = async (): Promise<void> => {
  const value = appId.value.trim()

  if (!isValidBankAppId(value)) {
    appIdError.value = getBankAppIdError(value)
    return
  }

  if (keyMode.value === 'expert' && !privateKeyPem.value.trim()) {
    credentialsError.value = 'La clé privée .pem est requise en mode expert.'
    return
  }

  appIdError.value = null
  credentialsError.value = null
  savingCredentials.value = true

  try {
    const response = await $fetch<CredentialsResponse>('/api/bank/enablebanking/credentials', {
      method: 'POST',
      body: {
        appId: value,
        environment: environment.value,
        mode: keyMode.value,
        ...(keyMode.value === 'expert' ? { privateKeyPem: privateKeyPem.value } : {}),
      },
    })

    certificatePem.value = response.certificatePem
    appId.value = response.connection.appId
    environment.value = response.connection.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX'
    privateKeyPem.value = ''
    await refresh()
    show('Application enregistrée', { tone: 'positive' })
  } catch (caught) {
    credentialsError.value = extractApiError(caught)
  } finally {
    savingCredentials.value = false
  }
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
  redirectUrl.value = buildBankRedirectUrl(configuredAppUrl, window.location.origin)
  accountCreated.value = localStorage.getItem(BANK_WIZARD_ACCOUNT_CREATED_KEY) === 'true'
  accountsLinked.value = localStorage.getItem(BANK_WIZARD_ACCOUNTS_LINKED_KEY) === 'true'

  const connection = data.value?.connection
  if (connection) {
    appId.value = connection.appId ?? ''
    environment.value = connection.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX'
    certificatePem.value = connection.certificatePem ?? null
  }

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

watch(accountCreated, (value) => {
  if (import.meta.client) localStorage.setItem(BANK_WIZARD_ACCOUNT_CREATED_KEY, String(value))
})

watch(accountsLinked, (value) => {
  if (import.meta.client) localStorage.setItem(BANK_WIZARD_ACCOUNTS_LINKED_KEY, String(value))
})
</script>
