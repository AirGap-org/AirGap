<template>
  <template v-if="!loggedIn">
    <slot />
  </template>

  <div v-else class="min-h-screen bg-background text-foreground">
    <!-- Sidebar desktop -->
    <aside class="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-background md:flex">
      <div class="flex h-16 items-center px-6">
        <NuxtLink to="/" class="text-lg font-semibold tracking-tight text-foreground">AirGap</NuxtLink>
      </div>

      <nav aria-label="Navigation principale" class="flex-1 space-y-1 px-3 py-4">
        <NuxtLink
            v-for="item in links"
            :key="item.to"
            :to="item.to"
            class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            active-class="bg-accent font-medium text-foreground"
        >
          <component :is="item.icon" class="h-4 w-4" />
          {{ item.label }}
        </NuxtLink>
      </nav>

      <div class="space-y-3 border-t border-border p-3">
        <div class="flex items-center justify-between gap-2 px-2">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium">{{ user?.name || 'Mon compte' }}</p>
            <p class="truncate text-xs text-muted-foreground">{{ user?.email || '' }}</p>
          </div>
          <button
              type="button"
              class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              :aria-label="isDark ? 'Activer le thème clair' : 'Activer le thème sombre'"
              @click="toggleTheme"
          >
            <Sun v-if="isDark" class="h-4 w-4" />
            <Moon v-else class="h-4 w-4" />
          </button>
        </div>

        <div class="px-2">
          <p class="mb-2 text-xs text-muted-foreground">Couleur d'accent</p>
          <AccentPicker />
        </div>

        <button
            type="button"
            class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            @click="logout"
        >
          <LogOut class="h-4 w-4" />
          Déconnexion
        </button>
      </div>
    </aside>

    <!-- Topbar mobile -->
    <header class="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:hidden">
      <NuxtLink to="/" class="font-semibold tracking-tight text-foreground">AirGap</NuxtLink>
      <div class="flex items-center gap-1">
        <button
            type="button"
            class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            :aria-label="isDark ? 'Activer le thème clair' : 'Activer le thème sombre'"
            @click="toggleTheme"
        >
          <Sun v-if="isDark" class="h-5 w-5" />
          <Moon v-else class="h-5 w-5" />
        </button>
        <NuxtLink
            to="/profile"
            class="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Mon profil"
        >
          <User class="h-5 w-5" />
        </NuxtLink>
      </div>
    </header>

    <main class="md:pl-64">
      <div class="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 md:px-8 md:pb-10 md:pt-10">
        <slot />
      </div>
    </main>

    <!-- Bottom nav mobile -->
    <nav
        aria-label="Navigation mobile"
        class="fixed bottom-0 left-0 z-40 w-full border-t border-border bg-background/95 backdrop-blur md:hidden"
    >
      <div class="flex h-16 items-center justify-around pb-1">
        <NuxtLink
            v-for="item in mobileLinks"
            :key="item.to"
            :to="item.to"
            class="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            active-class="text-primary-600 font-medium"
        >
          <component :is="item.icon" class="h-5 w-5" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import {
  ArrowRightLeft,
  Home,
  LogOut,
  Moon,
  PieChart,
  Settings,
  Sun,
  User,
  Wallet,
} from 'lucide-vue-next'

const { loggedIn, user, clear: clearSession } = useUserSession()
const isDark = ref(false)

const links = [
  { to: '/', label: 'Tableau de bord', icon: Home },
  { to: '/transactions', label: 'Transactions', icon: ArrowRightLeft },
  { to: '/budget', label: 'Budgets', icon: PieChart },
  { to: '/accounts', label: 'Comptes', icon: Wallet },
  { to: '/settings', label: 'Paramètres', icon: Settings },
]

const mobileLinks = [
  { to: '/', label: 'Accueil', icon: Home },
  { to: '/transactions', label: 'Transactions', icon: ArrowRightLeft },
  { to: '/budget', label: 'Budgets', icon: PieChart },
  { to: '/accounts', label: 'Comptes', icon: Wallet },
  { to: '/settings', label: 'Paramètres', icon: Settings },
]

onMounted(() => {
  isDark.value = document.documentElement.classList.contains('dark')
})

function toggleTheme() {
  const html = document.documentElement
  const next = !html.classList.contains('dark')
  html.classList.toggle('dark', next)
  isDark.value = next
  localStorage.setItem('theme', next ? 'dark' : 'light')
}

async function logout() {
  await clearSession()
  await navigateTo('/login')
}
</script>
