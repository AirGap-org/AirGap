<template>
  <section class="card p-5">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-foreground">Authentification à deux facteurs</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          {{ twoFactorEnabled ? 'La 2FA est activée.' : 'Renforcez la sécurité de votre compte.' }}
        </p>
      </div>
      <Badge class="shrink-0" :tone="twoFactorEnabled ? 'positive' : 'neutral'">
        {{ twoFactorEnabled ? 'Activée' : 'Désactivée' }}
      </Badge>
    </div>

    <div class="mt-4 space-y-4">
      <p v-if="errorMessage" role="alert" class="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ errorMessage }}
      </p>
      <p v-if="successMessage" role="status" class="rounded-lg border border-positive/30 bg-positive/5 px-3 py-2 text-sm text-positive">
        {{ successMessage }}
      </p>

      <div v-if="step === 'setup'" class="space-y-4">
        <p class="text-sm text-muted-foreground">Scannez ce QR code avec votre application d'authentification.</p>
        <div class="flex justify-center">
          <img :src="qrCode" alt="QR Code 2FA" class="h-44 w-44 rounded-lg border border-border bg-white p-2">
        </div>
        <p class="text-center text-sm text-muted-foreground">
          Ou saisissez ce code manuellement :
          <span class="mt-1 block break-all font-mono text-xs font-semibold text-foreground">{{ secret }}</span>
        </p>
        <div>
          <label for="code" class="mb-1.5 block text-[13px] font-medium text-foreground">Code de confirmation</label>
          <input
              id="code"
              v-model="code"
              type="text"
              inputmode="numeric"
              maxlength="6"
              autofocus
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
        <p class="text-sm text-muted-foreground">Saisissez votre code 2FA pour désactiver la vérification.</p>
        <div>
          <label for="code-disable" class="mb-1.5 block text-[13px] font-medium text-foreground">Code de vérification</label>
          <input
              id="code-disable"
              v-model="code"
              type="text"
              inputmode="numeric"
              maxlength="6"
              autofocus
              class="input-base text-center text-lg tracking-[0.35em]"
              placeholder="000000"
          >
        </div>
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
              autofocus
              class="input-base text-center text-lg tracking-[0.35em]"
              placeholder="000000"
          >
        </div>
      </div>

      <div v-if="twoFactorEnabled && step === 'idle'" class="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground">
        Codes de secours restants :
        <span class="font-medium text-foreground">{{ remainingCodes ?? '—' }}</span>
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

      <template v-if="twoFactorEnabled && step === 'idle'">
        <button type="button" class="btn btn-outline" @click="startRegenerate">
          Régénérer les codes de secours
        </button>
        <button type="button" class="btn btn-outline text-negative hover:bg-destructive/10" @click="step = 'disable'">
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

const { user, fetch: refreshSession } = useUserSession()

const step = ref<'idle' | 'setup' | 'recovery' | 'disable' | 'regenerate'>('idle')
const twoFactorEnabled = ref(user.value?.twoFactorEnabled ?? false)
const qrCode = ref('')
const secret = ref('')
const code = ref('')
const recoveryCodes = ref<string[]>([])
const remainingCodes = ref<number | null>(null)
const loading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

onMounted(() => {
  if (twoFactorEnabled.value) void fetchRemainingCodes()
})

watch(
    () => user.value?.twoFactorEnabled,
    (enabled) => {
      if (typeof enabled === 'boolean') twoFactorEnabled.value = enabled
      if (enabled) void fetchRemainingCodes()
    }
)

async function fetchRemainingCodes() {
  if (!twoFactorEnabled.value) {
    remainingCodes.value = 0
    return
  }

  try {
    const response = await $fetch<{ remaining: number }>('/api/auth/2fa/recovery-codes')
    remainingCodes.value = response.remaining
  } catch {
    remainingCodes.value = null
  }
}

async function startSetup() {
  errorMessage.value = ''
  loading.value = true

  await $fetch('/api/auth/2fa/setup', { method: 'POST' })
      .then((res: { qrCode: string; secret: string }) => {
        qrCode.value = res.qrCode
        secret.value = res.secret
        step.value = 'setup'
      })
      .catch(() => {
        errorMessage.value = 'Erreur lors de la génération du QR code.'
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
        twoFactorEnabled.value = true
        recoveryCodes.value = response.recoveryCodes ?? []
        remainingCodes.value = recoveryCodes.value.length
        step.value = 'recovery'
        code.value = ''
        successMessage.value = '2FA activée. Sauvegardez vos codes de secours ci-dessous.'
      })
      .catch(() => {
        errorMessage.value = 'Code incorrect, réessayez.'
        code.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}

async function handleDisable() {
  errorMessage.value = ''
  loading.value = true

  await $fetch('/api/auth/2fa/disable', {
    method: 'POST',
    body: { code: code.value }
  })
      .then(async () => {
        await refreshSession()
        twoFactorEnabled.value = false
        recoveryCodes.value = []
        remainingCodes.value = 0
        step.value = 'idle'
        code.value = ''
        successMessage.value = '2FA désactivée.'
      })
      .catch(() => {
        errorMessage.value = 'Code incorrect, réessayez.'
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
      .then((response) => {
        recoveryCodes.value = response.recoveryCodes ?? []
        remainingCodes.value = recoveryCodes.value.length
        step.value = 'recovery'
        code.value = ''
        successMessage.value = 'Nouveaux codes de secours générés. Les anciens ne sont plus valides.'
      })
      .catch(() => {
        errorMessage.value = 'Code incorrect, réessayez.'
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
