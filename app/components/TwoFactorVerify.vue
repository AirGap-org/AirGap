<template>
  <div class="flex min-h-screen items-center justify-center bg-background px-6 py-10">
    <div class="w-full max-w-sm">
      <p class="mb-8 text-lg font-semibold tracking-tight text-foreground">AirGap</p>

      <h1 class="text-2xl font-semibold tracking-tight text-foreground">Vérification en deux étapes</h1>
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

      <p class="mt-6 text-center text-sm text-muted-foreground">
        <NuxtLink to="/login" class="font-medium text-primary-600 hover:underline">Retour à la connexion</NuxtLink>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'AirGap | Vérification 2FA' })

const mode = ref<'totp' | 'recovery'>('totp')
const code = ref('')
const recoveryCode = ref('')
const errorMessage = ref('')
const loading = ref(false)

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
        const data = (error as { data?: { message?: string } }).data
        errorMessage.value = data?.message || 'Code incorrect, réessayez.'
        code.value = ''
        recoveryCode.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}
</script>
