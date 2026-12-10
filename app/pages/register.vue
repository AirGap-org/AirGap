<template>
  <div class="flex min-h-screen bg-background">
    <aside class="hidden w-1/2 flex-col justify-between border-r border-border bg-muted/40 p-10 lg:flex">
      <NuxtLink to="/" class="text-lg font-semibold tracking-tight text-foreground">AirGap</NuxtLink>

      <div class="max-w-sm">
        <p class="text-3xl font-semibold tracking-tight text-foreground">Reprenez la main<br>sur votre argent.</p>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
          Comptes, budgets et transactions — dans une interface calme, chiffrée et locale.
        </p>
        <ul class="mt-8 space-y-3 text-sm text-muted-foreground">
          <li class="flex items-center gap-2"><Wallet class="h-4 w-4 text-primary-600" aria-hidden="true" /> Tous vos comptes réunis</li>
          <li class="flex items-center gap-2"><PieChart class="h-4 w-4 text-primary-600" aria-hidden="true" /> Des budgets lisibles</li>
          <li class="flex items-center gap-2"><ShieldCheck class="h-4 w-4 text-primary-600" aria-hidden="true" /> Vos données restent chez vous</li>
        </ul>
      </div>

      <p class="text-xs text-muted-foreground">Open source · Hébergement maîtrisé</p>
    </aside>

    <main class="flex flex-1 items-center justify-center px-6 py-10">
      <div class="w-full max-w-sm">
        <p class="mb-8 text-lg font-semibold tracking-tight text-foreground lg:hidden">AirGap</p>

        <h1 class="text-2xl font-semibold tracking-tight text-foreground">Créer un compte</h1>
        <p class="mt-1 text-sm text-muted-foreground">Quelques secondes suffisent.</p>

        <p v-if="errorMessage" role="alert" class="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {{ errorMessage }}
        </p>

        <form class="mt-6 space-y-4" @submit.prevent="handleRegister">
          <div>
            <label for="name" class="mb-1.5 block text-[13px] font-medium text-foreground">Nom</label>
            <input id="name" v-model="form.name" type="text" required autocomplete="name" class="input-base" placeholder="Votre nom">
          </div>
          <div>
            <label for="reg-email" class="mb-1.5 block text-[13px] font-medium text-foreground">Email</label>
            <input id="reg-email" v-model="form.email" type="email" required autocomplete="email" class="input-base" placeholder="votre@email.com">
          </div>
          <div>
            <label for="reg-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Mot de passe</label>
            <input id="reg-password" v-model="form.password" type="password" required minlength="8" autocomplete="new-password" class="input-base" placeholder="8 caractères minimum">
          </div>
          <div>
            <label for="confirm-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Confirmer le mot de passe</label>
            <input
                id="confirm-password"
                v-model="form.confirmPassword"
                type="password"
                required
                autocomplete="new-password"
                class="input-base"
                :class="form.confirmPassword && form.password !== form.confirmPassword ? 'border-negative' : ''"
                placeholder="Confirmer votre mot de passe"
            >
          </div>
          <div class="flex items-start gap-2">
            <input
                id="accept-legal"
                v-model="form.acceptedLegal"
                type="checkbox"
                required
                class="mt-0.5 h-4 w-4 rounded border-input text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
            <label for="accept-legal" class="text-[13px] leading-snug text-muted-foreground">
              J'accepte les
              <NuxtLink to="/cgu" class="font-medium text-primary-600 hover:underline">conditions d'utilisation</NuxtLink>
              et la
              <NuxtLink to="/confidentialite" class="font-medium text-primary-600 hover:underline">politique de confidentialité</NuxtLink>.
              Je certifie avoir au moins 15 ans.
            </label>
          </div>
          <button type="submit" class="btn btn-primary w-full">Créer un compte</button>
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
              S'enregistrer avec Google
            </button>
            <button
                v-if="oauthProviders?.github"
                type="button"
                class="btn btn-outline w-full"
                @click="navigateTo('/auth/github', { external: true })"
            >
              <Github class="h-4 w-4" aria-hidden="true" />
              S'enregistrer avec GitHub
            </button>
          </div>
        </div>
        <p v-else class="mt-6 text-center text-xs text-muted-foreground">
          Connexion Google/GitHub non configurée sur cet environnement.
        </p>

        <p v-if="hasOAuthProvider" class="mt-4 text-center text-[11px] leading-snug text-muted-foreground">
          En continuant avec un fournisseur OAuth, vous acceptez les
          <NuxtLink to="/cgu" class="font-medium text-primary-600 hover:underline">CGU</NuxtLink>
          et la
          <NuxtLink to="/confidentialite" class="font-medium text-primary-600 hover:underline">politique de confidentialité</NuxtLink>.
        </p>

        <p class="mt-6 text-center text-sm text-muted-foreground">
          Vous avez déjà un compte ?
          <NuxtLink to="/login" class="font-medium text-primary-600 hover:underline">Se connecter</NuxtLink>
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
import { Github, PieChart, ShieldCheck, Wallet } from 'lucide-vue-next'

definePageMeta({ middleware: ['guest'], layout: 'auth' })
useHead({ title: 'AirGap | S\'enregistrer' })

const form = reactive({ name: '', email: '', password: '', confirmPassword: '', acceptedLegal: false })
const errorMessage = ref('')
const route = useRoute()
const { data: oauthProviders } = await useFetch('/api/auth/providers')
const hasOAuthProvider = computed(() => Boolean(oauthProviders.value?.google || oauthProviders.value?.github))

if (route.query.error === 'wrong_provider') {
  errorMessage.value = 'Votre email est déjà utilisé pour un autre compte'
}

async function handleRegister() {
  errorMessage.value = ''
  if (!form.acceptedLegal) {
    errorMessage.value = 'Vous devez accepter les conditions d’utilisation et la politique de confidentialité.'
    return
  }
  if (form.password !== form.confirmPassword) {
    errorMessage.value = 'Les mots de passe ne correspondent pas.'
    return
  }

  try {
    await $fetch('/api/auth/register', {
      method: 'POST',
      body: { name: form.name, email: form.email, password: form.password },
    })
    // Navigation complète : le serveur revalide le cookie et rend le dashboard.
    window.location.replace('/')
  } catch (error) {
    const data = (error as { data?: { message?: string } }).data
    errorMessage.value = data?.message || 'Une erreur est survenue lors de l’inscription'
  }
}
</script>
