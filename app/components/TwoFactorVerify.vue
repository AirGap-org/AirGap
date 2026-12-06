<template>
  <div class="flex min-h-screen items-center justify-center bg-background px-6 py-10">
    <div class="w-full max-w-sm">
      <p class="mb-8 text-lg font-semibold tracking-tight text-foreground">AirGap</p>

      <h1 class="text-2xl font-semibold tracking-tight text-foreground">Vérification en deux étapes</h1>

      <template v-if="misconfigured">
        <div role="alert" class="mt-4 space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <p>
            La 2FA est activée sur ce compte, mais aucun secret valide n’est configuré.
            Il est impossible de vérifier un code pour le moment.
          </p>
          <p>
            Contactez l’administrateur de l’instance pour réinitialiser la 2FA. La procédure
            est décrite dans la documentation.
          </p>
        </div>
      </template>

      <template v-else>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ mode === 'totp'
            ? "Saisissez le code à 6 chiffres généré par votre application d'authentification."
            : 'Saisissez l’un de vos codes de secours à usage unique.' }}
        </p>

        <p v-if="errorMessage" role="alert" class="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {{ errorMessage }}
        </p>

        <form class="mt-6 space-y-4" @submit.prevent="handleVerify">
          <div v-if="mode === 'totp'">
            <label for="code" class="mb-1.5 block text-[13px] font-medium text-foreground">Code de vérification</label>
            <input
                id="code"
                v-model="code"
                type="text"
                inputmode="numeric"
                maxlength="6"
                required
                autofocus
                autocomplete="one-time-code"
                class="input-base text-center text-lg tracking-[0.35em]"
                placeholder="000000"
            >
          </div>
          <div v-else>
            <label for="recovery-code" class="mb-1.5 block text-[13px] font-medium text-foreground">Code de secours</label>
            <input
                id="recovery-code"
                v-model="recoveryCode"
                type="text"
                maxlength="14"
                required
                autofocus
                autocomplete="off"
                spellcheck="false"
                class="input-base text-center font-mono text-lg tracking-[0.2em]"
                placeholder="XXXX-XXXX-XXXX"
            >
          </div>
          <button type="submit" class="btn btn-primary w-full" :disabled="loading">
            {{ loading ? 'Vérification…' : 'Vérifier' }}
          </button>
        </form>

        <button
            type="button"
            class="mt-4 w-full text-center text-sm font-medium text-primary-600 hover:underline"
            @click="toggleMode"
        >
          {{ mode === 'totp' ? 'Utiliser un code de secours' : "Utiliser l'application d'authentification" }}
        </button>
      </template>

      <p class="mt-6 text-center text-sm text-muted-foreground">
        <a
            :href="docsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="font-medium text-primary-600 hover:underline"
        >
          Besoin d’aide pour récupérer l’accès ?
        </a>
      </p>

      <p class="mt-2 text-center text-sm text-muted-foreground">
        <NuxtLink to="/login" class="font-medium text-primary-600 hover:underline">Retour à la connexion</NuxtLink>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'AirGap | Vérification 2FA' })

const config = useRuntimeConfig()
const docsUrl = computed(() =>
    (config.public?.docsUrl as string | undefined)
    || 'https://gitlab.com/airgap-app/AirGap/-/blob/master/README.md#scripts-dexploitation'
)

const mode = ref<'totp' | 'recovery'>('totp')
const code = ref('')
const recoveryCode = ref('')
const errorMessage = ref('')
const loading = ref(false)
const misconfigured = ref(false)

onMounted(async () => {
  try {
    const status = await $fetch<{ enabled: boolean; hasSecret: boolean }>('/api/auth/2fa/status')
    if (!status.enabled) {
      // La 2FA a été désactivée (réinitialisation admin) : la session n'est
      // plus en attente, on retourne à l'application.
      window.location.replace('/')
      return
    }
    misconfigured.value = status.enabled && !status.hasSecret
  } catch {
    // Le statut est informatif : on laisse la vérification classique si l'appel échoue.
  }
})

function toggleMode() {
  mode.value = mode.value === 'totp' ? 'recovery' : 'totp'
  code.value = ''
  recoveryCode.value = ''
  errorMessage.value = ''
}

async function handleVerify() {
  errorMessage.value = ''
  loading.value = true

  const body = mode.value === 'totp'
      ? { code: code.value }
      : { recoveryCode: recoveryCode.value }

  await $fetch('/api/auth/2fa/verify', {
    method: 'POST',
    body
  })
      .then(() => {
        // Navigation complète : la session complète est revalidée côté serveur.
        window.location.replace('/')
      })
      .catch((error) => {
        const data = (error as { data?: { message?: string; statusCode?: number } }).data
        if (data?.statusCode === 409) {
          misconfigured.value = true
          return
        }
        errorMessage.value = data?.message || 'Code incorrect, réessayez.'
        code.value = ''
        recoveryCode.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}
</script>
