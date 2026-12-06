<template>
  <section class="card p-5">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-foreground">Authentification à deux facteurs</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          <template v-if="!twoFactorEnabled">Optionnel, mais fortement conseillé.</template>
          <template v-else-if="hasSecret">La 2FA est activée.</template>
          <template v-else>Configuration incomplète.</template>
        </p>
      </div>
      <Badge class="shrink-0" :tone="twoFactorEnabled && hasSecret ? 'positive' : twoFactorEnabled ? 'negative' : 'neutral'">
        {{ twoFactorEnabled && hasSecret ? 'Activée' : twoFactorEnabled ? 'Erreur' : 'Désactivée' }}
      </Badge>
    </div>

    <div class="mt-4 space-y-4">
      <p v-if="errorMessage" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ errorMessage }}
      </p>
      <p v-if="successMessage" role="status" class="rounded-lg border border-positive/30 bg-positive/5 px-3 py-2 text-sm text-positive">
        {{ successMessage }}
      </p>

      <div
          v-if="twoFactorEnabled && !hasSecret"
          role="alert"
          class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
      >
        <p>
          La 2FA est activée sur ce compte, mais aucun secret valide n’est enregistré.
          Contactez l’administrateur de l’instance pour la réinitialiser.
        </p>
        <a :href="docsUrl" target="_blank" rel="noopener noreferrer" class="mt-2 inline-block font-medium underline">
          Documentation de récupération
        </a>
      </div>

      <div v-if="step === 'setup'" class="space-y-4">
        <p class="text-sm text-muted-foreground">
          Scannez ce QR code avec votre application d’authentification, puis saisissez le code
          à 6 chiffres pour confirmer.
        </p>
        <div class="flex justify-center">
          <img :src="qrCode" alt="QR Code 2FA" class="h-52 w-52 rounded-lg border border-border bg-white p-2">
        </div>
        <p class="text-center text-sm text-muted-foreground">
          Ou saisissez ce code manuellement :
          <span class="mt-1 block break-all font-mono text-xs font-semibold text-foreground">{{ secret }}</span>
        </p>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" class="btn btn-outline" @click="copySecret">Copier le secret</button>
          <a
              v-if="otpauthUrl"
              :href="otpauthUrl"
              class="btn btn-outline"
              target="_blank"
              rel="noopener noreferrer"
          >
            Ouvrir le lien d’activation
          </a>
        </div>
        <p class="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          La 2FA ne sera activée qu’après validation d’un code valide ci-dessous.
        </p>
        <div>
          <label for="code" class="mb-1.5 block text-[13px] font-medium text-foreground">Code de confirmation</label>
          <input
              id="code"
              v-model="code"
              type="text"
              inputmode="numeric"
              maxlength="6"
              autocomplete="one-time-code"
              class="input-base text-center text-lg tracking-[0.35em]"
              placeholder="000000"
          >
        </div>
      </div>

      <div v-if="step === 'recovery'" class="space-y-4">
        <div class="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          Conservez ces codes de secours en lieu sûr. Ils permettent de vous connecter si vous perdez
          votre application d'authentification. Ils ne seront plus affichés.
        </div>
        <div class="grid grid-cols-2 gap-2 rounded-lg border border-border p-3 font-mono text-sm">
          <span v-for="recoveryCode in recoveryCodes" :key="recoveryCode" class="text-center tracking-wider text-foreground">
            {{ recoveryCode }}
          </span>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-outline" @click="copyRecoveryCodes">Copier</button>
          <button type="button" class="btn btn-outline" @click="downloadRecoveryCodes">Télécharger</button>
        </div>
      </div>

      <div v-if="step === 'disable'" class="space-y-4">
        <p class="text-sm text-muted-foreground">
          {{ disableMode === 'totp'
            ? 'Saisissez votre code 2FA pour désactiver la vérification.'
            : 'Saisissez l’un de vos codes de secours pour désactiver la vérification.' }}
        </p>
        <div>
          <label for="code-disable" class="mb-1.5 block text-[13px] font-medium text-foreground">
            {{ disableMode === 'totp' ? 'Code de vérification' : 'Code de secours' }}
          </label>
          <input
              id="code-disable"
              v-model="code"
              type="text"
              :inputmode="disableMode === 'totp' ? 'numeric' : 'text'"
              :maxlength="disableMode === 'totp' ? 6 : 14"
              :placeholder="disableMode === 'totp' ? '000000' : 'XXXX-XXXX-XXXX'"
              autocomplete="off"
              spellcheck="false"
              class="input-base text-center text-lg"
              :class="disableMode === 'totp' ? 'tracking-[0.35em]' : 'font-mono tracking-[0.2em]'"
          >
        </div>
        <button
            type="button"
            class="text-sm font-medium text-primary-600 hover:underline"
            @click="toggleDisableMode"
        >
          {{ disableMode === 'totp' ? 'Utiliser un code de secours' : "Utiliser l'application d'authentification" }}
        </button>
      </div>

      <div v-if="step === 'regenerate'" class="space-y-4">
        <p class="text-sm text-muted-foreground">
          Saisissez votre code 2FA pour générer 10 nouveaux codes de secours. Les anciens codes seront invalidés.
        </p>
        <div>
          <label for="code-regenerate" class="mb-1.5 block text-[13px] font-medium text-foreground">Code de vérification</label>
          <input
              id="code-regenerate"
              v-model="code"
              type="text"
              inputmode="numeric"
              maxlength="6"
              class="input-base text-center text-lg tracking-[0.35em]"
              placeholder="000000"
          >
        </div>
      </div>

      <div v-if="twoFactorEnabled && hasSecret && step === 'idle'" class="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground">
        Codes de secours restants :
        <span class="font-medium text-foreground">{{ remainingCodes ?? '—' }}</span>
      </div>

      <div
          v-if="twoFactorEnabled && hasSecret && remainingCodes === 0 && step === 'idle'"
          role="status"
          class="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-warning"
      >
        Aucun code de secours disponible. Régénérez-les dès maintenant pour ne pas perdre l’accès à votre compte.
      </div>
    </div>

    <div class="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
      <template v-if="!twoFactorEnabled && step === 'idle'">
        <button type="button" class="btn btn-primary" :disabled="loading" @click="startSetup">
          {{ loading ? 'Chargement…' : 'Activer la 2FA' }}
        </button>
      </template>

      <template v-if="step === 'setup'">
        <button type="button" class="btn btn-ghost" @click="step = 'idle'">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="loading" @click="handleEnable">
          {{ loading ? 'Vérification…' : 'Confirmer l’activation' }}
        </button>
      </template>

      <template v-if="step === 'recovery'">
        <button type="button" class="btn btn-primary" @click="finishRecovery">
          J'ai sauvegardé mes codes
        </button>
      </template>

      <template v-if="twoFactorEnabled && hasSecret && step === 'idle'">
        <button type="button" class="btn btn-outline" @click="startRegenerate">
          Régénérer les codes de secours
        </button>
        <button type="button" class="btn btn-outline text-negative hover:bg-destructive/10" @click="startDisable">
          Désactiver la 2FA
        </button>
      </template>

      <template v-if="step === 'regenerate'">
        <button type="button" class="btn btn-ghost" @click="step = 'idle'">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="loading" @click="handleRegenerate">
          {{ loading ? 'Vérification…' : 'Générer de nouveaux codes' }}
        </button>
      </template>

      <template v-if="step === 'disable'">
        <button type="button" class="btn btn-ghost" @click="step = 'idle'">Annuler</button>
        <button type="button" class="btn bg-destructive text-destructive-foreground" :disabled="loading" @click="handleDisable">
          {{ loading ? 'Vérification…' : 'Confirmer la désactivation' }}
        </button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import Badge from '~/components/Badge.vue'

const config = useRuntimeConfig()
const docsUrl = computed(() =>
    (config.public?.docsUrl as string | undefined)
    || 'https://gitlab.com/airgap-app/AirGap/-/blob/master/README.md#scripts-dexploitation'
)

const { user, fetch: refreshSession } = useUserSession()

const step = ref<'idle' | 'setup' | 'recovery' | 'disable' | 'regenerate'>('idle')
const twoFactorEnabled = ref(user.value?.twoFactorEnabled ?? false)
const hasSecret = ref(true)
const qrCode = ref('')
const secret = ref('')
const otpauthUrl = ref('')
const code = ref('')
const recoveryCodes = ref<string[]>([])
const remainingCodes = ref<number | null>(null)
const disableMode = ref<'totp' | 'recovery'>('totp')
const loading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

onMounted(() => {
  void refreshStatus()
})

watch(
    () => user.value?.twoFactorEnabled,
    () => {
      void refreshStatus()
    }
)

function getApiMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = (error as { data?: { message?: string } }).data
    if (data?.message) return data.message
  }
  return fallback
}

/**
 * L'état de la session peut être périmé (activation depuis un autre onglet).
 * On interroge toujours le serveur avant d'afficher « Activée ».
 */
async function refreshStatus() {
  try {
    const response = await $fetch<{
      enabled: boolean
      hasSecret: boolean
      remainingRecoveryCodes: number
    }>('/api/auth/2fa/status')

    twoFactorEnabled.value = response.enabled
    hasSecret.value = response.hasSecret
    remainingCodes.value = response.remainingRecoveryCodes
  } catch {
    twoFactorEnabled.value = user.value?.twoFactorEnabled ?? twoFactorEnabled.value
    remainingCodes.value = twoFactorEnabled.value ? null : 0
  }
}

async function startSetup() {
  errorMessage.value = ''
  successMessage.value = ''
  loading.value = true

  await $fetch<{ qrCode: string; secret: string; otpauthUrl: string }>('/api/auth/2fa/setup', { method: 'POST' })
      .then((res) => {
        qrCode.value = res.qrCode
        secret.value = res.secret
        otpauthUrl.value = res.otpauthUrl
        step.value = 'setup'
      })
      .catch(async (error) => {
        await refreshStatus()
        errorMessage.value = getApiMessage(
          error,
          'Impossible de générer le QR code. Réessayez ; si le problème persiste, vérifiez que les migrations sont appliquées.'
        )
      })
      .finally(() => {
        loading.value = false
      })
}

async function handleEnable() {
  errorMessage.value = ''
  loading.value = true

  await $fetch<{ recoveryCodes: string[] }>('/api/auth/2fa/enable', {
    method: 'POST',
    body: { code: code.value }
  })
      .then(async (response) => {
        await refreshSession()
        await refreshStatus()
        twoFactorEnabled.value = true
        recoveryCodes.value = response.recoveryCodes ?? []
        remainingCodes.value = recoveryCodes.value.length
        step.value = 'recovery'
        code.value = ''
        successMessage.value = '2FA activée. Sauvegardez vos codes de secours ci-dessous.'
      })
      .catch(async (error) => {
        await refreshStatus()
        errorMessage.value = getApiMessage(
          error,
          'Impossible d’activer la 2FA. Réessayez ; si le problème persiste, vérifiez que les migrations sont appliquées.'
        )
        code.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}

function startDisable() {
  errorMessage.value = ''
  successMessage.value = ''
  code.value = ''
  disableMode.value = 'totp'
  step.value = 'disable'
}

function toggleDisableMode() {
  disableMode.value = disableMode.value === 'totp' ? 'recovery' : 'totp'
  code.value = ''
}

async function handleDisable() {
  errorMessage.value = ''
  loading.value = true

  const body = disableMode.value === 'totp'
      ? { code: code.value }
      : { recoveryCode: code.value }

  await $fetch('/api/auth/2fa/disable', {
    method: 'POST',
    body
  })
      .then(async () => {
        await refreshSession()
        await refreshStatus()
        twoFactorEnabled.value = false
        recoveryCodes.value = []
        remainingCodes.value = 0
        step.value = 'idle'
        code.value = ''
        successMessage.value = '2FA désactivée.'
      })
      .catch(async (error) => {
        errorMessage.value = getApiMessage(error, 'Code incorrect, réessayez.')
        code.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}

function startRegenerate() {
  errorMessage.value = ''
  successMessage.value = ''
  code.value = ''
  step.value = 'regenerate'
}

async function handleRegenerate() {
  errorMessage.value = ''
  loading.value = true

  await $fetch<{ recoveryCodes: string[] }>('/api/auth/2fa/recovery-codes', {
    method: 'POST',
    body: { code: code.value }
  })
      .then(async (response) => {
        recoveryCodes.value = response.recoveryCodes ?? []
        remainingCodes.value = recoveryCodes.value.length
        step.value = 'recovery'
        code.value = ''
        successMessage.value = 'Nouveaux codes de secours générés. Les anciens ne sont plus valides.'
      })
      .catch((error) => {
        errorMessage.value = getApiMessage(error, 'Code incorrect, réessayez.')
        code.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}

function finishRecovery() {
  recoveryCodes.value = []
  step.value = 'idle'
  successMessage.value = 'Codes de secours enregistrés. Conservez-les en lieu sûr.'
}

async function copySecret() {
  try {
    await navigator.clipboard.writeText(secret.value)
    successMessage.value = 'Secret copié dans le presse-papiers.'
  } catch {
    errorMessage.value = 'Impossible de copier le secret automatiquement.'
  }
}

async function copyRecoveryCodes() {
  try {
    await navigator.clipboard.writeText(recoveryCodes.value.join('\n'))
    successMessage.value = 'Codes copiés dans le presse-papiers.'
  } catch {
    errorMessage.value = 'Impossible de copier les codes automatiquement.'
  }
}

function downloadRecoveryCodes() {
  const content = [
    'AirGap — codes de secours 2FA',
    'Chaque code ne peut être utilisé qu’une seule fois.',
    '',
    ...recoveryCodes.value,
    '',
  ].join('\n')

  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'airgap-codes-secours.txt'
  anchor.click()
  URL.revokeObjectURL(url)
}
</script>
