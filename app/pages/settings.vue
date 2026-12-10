<template>
  <div>
    <PageHeader title="Paramètres" description="Adaptez AirGap à votre façon de travailler." />

    <div class="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
      <nav class="card sticky top-20 hidden p-2 lg:block" aria-label="Sections des paramètres">
        <a
            v-for="section in sections"
            :key="section.id"
            :href="`#${section.id}`"
            class="nav-link text-[13px]"
        >
          {{ section.label }}
        </a>
      </nav>

      <div class="space-y-4">
        <section id="apparence" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Apparence</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Thème, accent et densité de l'interface.</p>

          <div class="mt-4 space-y-4">
            <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="text-[13px] font-medium text-foreground">Thème</p>
                <p class="text-xs text-muted-foreground">Clair, sombre ou selon le système.</p>
              </div>
              <div class="flex gap-1 rounded-lg border border-border bg-muted p-1">
                <button
                    v-for="option in themeOptions"
                    :key="option.value"
                    type="button"
                    class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
                    :class="theme === option.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
                    @click="setTheme(option.value)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 border-t border-border pt-4">
              <div>
                <p class="text-[13px] font-medium text-foreground">Palette</p>
                <p class="text-xs text-muted-foreground">Deux couleurs : revenus et dépenses. Classique par défaut.</p>
              </div>
              <ThemePicker />
            </div>

            <div class="flex items-center justify-between gap-3 border-t border-border pt-4">
              <div>
                <p class="text-[13px] font-medium text-foreground">Densité</p>
                <p class="text-xs text-muted-foreground">Compacte pour afficher plus de lignes.</p>
              </div>
              <div class="flex gap-1 rounded-lg border border-border bg-muted p-1">
                <button
                    v-for="option in densityOptions"
                    :key="option.value"
                    type="button"
                    class="cursor-pointer rounded-md px-3 py-1 text-[13px] font-medium transition-colors"
                    :class="density === option.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
                    @click="setDensity(option.value)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 border-t border-border pt-4">
              <div>
                <p class="text-[13px] font-medium text-foreground">Barre latérale</p>
                <p class="text-xs text-muted-foreground">Réduite en mode icônes.</p>
              </div>
              <button type="button" class="btn btn-outline h-8 px-3 text-[13px]" @click="toggleSidebar">
                {{ sidebarCollapsed ? 'Déployer' : 'Réduire' }}
              </button>
            </div>
          </div>
        </section>

        <section id="compte" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Compte</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Identité, sécurité et catégories.</p>

          <div class="mt-4 divide-y divide-border">
            <NuxtLink to="/profile" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><User class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Profil et mot de passe</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/categories" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><Tag class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Gérer les catégories</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/profile" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><ShieldCheck class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Authentification à deux facteurs</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/profile#export" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><Download class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Exporter mes données</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
          </div>
        </section>

        <BankConnectionCard v-if="bankEnabled" id="connexion-bancaire" />

        <section id="legal" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Informations légales</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Documents publiés par l'opérateur de cette instance.</p>

          <div class="mt-4 divide-y divide-border">
            <NuxtLink to="/mentions-legales" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><Scale class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Mentions légales</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/confidentialite" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><ShieldCheck class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Politique de confidentialité</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/cgu" class="flex items-center justify-between gap-3 py-3 text-sm text-foreground transition-colors hover:text-primary-600">
              <span class="flex items-center gap-2"><ScrollText class="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Conditions générales d'utilisation</span>
              <ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </NuxtLink>
          </div>
        </section>

        <section id="raccourcis" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Raccourcis</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Pour aller plus vite au clavier.</p>
          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex items-center justify-between">
              <dt class="text-muted-foreground">Ouvrir la palette de commandes</dt>
              <dd class="flex gap-1"><span class="kbd">⌘</span><span class="kbd">K</span></dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-muted-foreground">Nouvelle transaction</dt>
              <dd><span class="kbd">N</span></dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-muted-foreground">Rechercher</dt>
              <dd><span class="kbd">/</span></dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ChevronRight, Download, Scale, ScrollText, ShieldCheck, Tag, User } from 'lucide-vue-next'

useHead({ title: 'AirGap | Paramètres' })
definePageMeta({ middleware: ['authenticated'] })

const theme = ref('system')
const density = ref('comfortable')
const sidebarCollapsed = ref(false)

const bankEnabled = useBankSyncEnabled()

const sections = computed(() => [
  { id: 'apparence', label: 'Apparence' },
  { id: 'compte', label: 'Compte' },
  ...(bankEnabled ? [{ id: 'connexion-bancaire', label: 'Connexion bancaire' }] : []),
  { id: 'legal', label: 'Informations légales' },
  { id: 'raccourcis', label: 'Raccourcis' },
])

const themeOptions = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
  { value: 'system', label: 'Système' },
]

const densityOptions = [
  { value: 'comfortable', label: 'Confortable' },
  { value: 'compact', label: 'Compacte' },
]

onMounted(() => {
  const savedTheme = localStorage.getItem('theme')
  theme.value = savedTheme === 'dark' ? 'dark' : savedTheme === 'light' ? 'light' : 'system'
  density.value = document.documentElement.dataset.density === 'compact' ? 'compact' : 'comfortable'
  sidebarCollapsed.value = document.documentElement.dataset.sidebar === 'collapsed'
})

function setTheme(value) {
  theme.value = value
  const html = document.documentElement
  if (value === 'system') {
    localStorage.removeItem('theme')
    html.classList.toggle('dark', globalThis.matchMedia('(prefers-color-scheme: dark)').matches)
  } else {
    localStorage.setItem('theme', value)
    html.classList.toggle('dark', value === 'dark')
  }
  window.dispatchEvent(new CustomEvent('airgap:theme'))
}

function setDensity(value) {
  density.value = value
  document.documentElement.dataset.density = value
  localStorage.setItem('density', value)
}

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value
  document.documentElement.dataset.sidebar = sidebarCollapsed.value ? 'collapsed' : 'expanded'
  localStorage.setItem('sidebar', sidebarCollapsed.value ? 'collapsed' : 'expanded')
  window.dispatchEvent(new CustomEvent('airgap:sidebar'))
}
</script>
