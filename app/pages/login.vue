<template>
  <div class="flex min-h-screen bg-background">
    <aside class="hidden w-1/2 flex-col justify-between border-r border-border bg-muted/40 p-10 lg:flex">
      <NuxtLink to="/" class="text-lg font-semibold tracking-tight text-foreground">AirGap</NuxtLink>

      <div class="max-w-sm">
        <p class="text-3xl font-semibold tracking-tight text-foreground">Vos finances.<br>Vos règles.</p>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
          Une gestion d'argent saine, chiffrée et locale. Vous seul gardez le contrôle.
        </p>
        <ul class="mt-8 space-y-3 text-sm text-muted-foreground">
          <li class="flex items-center gap-2"><ShieldCheck class="h-4 w-4 text-primary-600" aria-hidden="true" /> Chiffré de bout en bout</li>
          <li class="flex items-center gap-2"><Lock class="h-4 w-4 text-primary-600" aria-hidden="true" /> Sans revente de données</li>
          <li class="flex items-center gap-2"><Sparkles class="h-4 w-4 text-primary-600" aria-hidden="true" /> Catégorisation assistée</li>
        </ul>
      </div>

      <p class="text-xs text-muted-foreground">Open source · Hébergement maîtrisé</p>
    </aside>

    <main class="flex flex-1 items-center justify-center px-6 py-10">
      <div class="w-full max-w-sm">
        <p class="mb-8 text-lg font-semibold tracking-tight text-foreground lg:hidden">AirGap</p>

        <h1 class="text-2xl font-semibold tracking-tight text-foreground">Se connecter</h1>
        <p class="mt-1 text-sm text-muted-foreground">Accédez à votre espace.</p>

        <p v-if="errorMessage" role="alert" class="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {{ errorMessage }}
        </p>

        <form class="mt-6 space-y-4" @submit.prevent="handleLogin">
          <div>
            <label for="email" class="mb-1.5 block text-[13px] font-medium text-foreground">Email</label>
            <input
                id="email"
                v-model="credentials.email"
                type="email"
                required
                autocomplete="email"
                class="input-base"
                placeholder="votre@email.com"
            >
          </div>
          <div>
            <label for="password" class="mb-1.5 block text-[13px] font-medium text-foreground">Mot de passe</label>
            <input
                id="password"
                v-model="credentials.password"
                type="password"
                required
                autocomplete="current-password"
                class="input-base"
                placeholder="••••••••"
            >
          </div>
          <button type="submit" class="btn btn-primary w-full">Se connecter</button>
        </form>

        <div v-if="hasOAuthProvider" class="mt-6">
          <div class="relative flex items-center">
            <div class="h-px flex-1 bg-border" />
            <span class="px-3 text-xs text-muted-foreground">ou</span>
            <div class="h-px flex-1 bg-border" />
          </div>
          <div class="mt-4 space-y-2">
            <button
                v-if="oauthProviders?.google"
                type="button"
                class="btn btn-outline w-full"
                @click="navigateTo('/auth/google', { external: true })"
            >
              <span class="text-sm font-semibold">G</span>
              Continuer avec Google
            </button>
            <button
                v-if="oauthProviders?.github"
                type="button"
                class="btn btn-outline w-full"
                @click="navigateTo('/auth/github', { external: true })"
            >
              <Github class="h-4 w-4" aria-hidden="true" />
              Continuer avec GitHub
            </button>
          </div>
        </div>
        <p v-else class="mt-6 text-center text-xs text-muted-foreground">
          Connexion Google/GitHub non configurée sur cet environnement.
        </p>

        <p class="mt-6 text-center text-sm text-muted-foreground">
          Pas encore de compte ?
          <NuxtLink to="/register" class="font-medium text-primary-600 hover:underline">Créer un compte</NuxtLink>
        </p>

        <nav aria-label="Informations légales" class="mt-8 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <NuxtLink to="/mentions-legales" class="hover:text-foreground hover:underline">Mentions légales</NuxtLink>
          <NuxtLink to="/confidentialite" class="hover:text-foreground hover:underline">Confidentialité</NuxtLink>
          <NuxtLink to="/cgu" class="hover:text-foreground hover:underline">CGU</NuxtLink>
        </nav>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Github, Lock, ShieldCheck, Sparkles } from 'lucide-vue-next'

definePageMeta({ middleware: ['guest'], layout: 'auth' })
useHead({ title: 'AirGap | Se connecter' })

const { data: oauthProviders } = await useFetch('/api/auth/providers')
const hasOAuthProvider = computed(() => Boolean(oauthProviders.value?.google || oauthProviders.value?.github))
const credentials = ref({ email: '', password: '' })
const errorMessage = ref('')
const route = useRoute()

if (route.query.error === 'wrong_provider') {
  errorMessage.value = 'Votre email est déjà utilisé pour un autre compte'
}

if (route.query.error === 'session') {
  errorMessage.value = 'Votre session a expiré. Reconnectez-vous puis relancez la connexion bancaire.'
}

async function handleLogin() {
  errorMessage.value = ''
  try {
    const response = await $fetch<{ requiresTwoFactor?: boolean }>('/api/auth/login', {
      method: 'POST',
      body: {
        email: credentials.value.email,
        password: credentials.value.password,
      }
    })

    // Navigation complète : le serveur revalide le cookie et rend la page cible.
    // Cela évite les courses entre refreshSession() et les middlewares d'auth.
    window.location.replace(response.requiresTwoFactor ? '/auth/2fa' : '/')
  } catch (error) {
    const data = (error as { data?: { message?: string } }).data
    errorMessage.value = data?.message || 'Email ou mot de passe incorrect'
  }
}
</script>
