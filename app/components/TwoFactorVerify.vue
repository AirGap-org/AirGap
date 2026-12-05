<template>
  <div class="flex min-h-screen items-center justify-center bg-background px-6 py-10">
    <div class="w-full max-w-sm">
      <p class="mb-8 text-lg font-semibold tracking-tight text-foreground">AirGap</p>

      <h1 class="text-2xl font-semibold tracking-tight text-foreground">Vérification en deux étapes</h1>
      <p class="mt-1 text-sm text-muted-foreground">
        Saisissez le code à 6 chiffres généré par votre application d'authentification.
      </p>

      <p v-if="errorMessage" role="alert" class="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        {{ errorMessage }}
      </p>

      <form class="mt-6 space-y-4" @submit.prevent="handleVerify">
        <div>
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
        <button type="submit" class="btn btn-primary w-full" :disabled="loading">
          {{ loading ? 'Vérification…' : 'Vérifier' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'AirGap | Vérification 2FA' })

const { fetch: refreshSession } = useUserSession()
const code = ref('')
const errorMessage = ref('')
const loading = ref(false)

async function handleVerify() {
  errorMessage.value = ''
  loading.value = true

  await $fetch('/api/auth/2fa/verify', {
    method: 'POST',
    body: { code: code.value }
  })
      .then(async () => {
        await refreshSession()
        await navigateTo('/')
      })
      .catch(() => {
        errorMessage.value = 'Code incorrect, réessayez.'
        code.value = ''
      })
      .finally(() => {
        loading.value = false
      })
}
</script>
