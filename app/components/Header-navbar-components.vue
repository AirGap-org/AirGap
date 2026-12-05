<template>
  <div v-if="loggedIn">
    <header
        class="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/90 backdrop-blur transition-colors duration-300">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <NuxtLink to="/" class="text-lg font-semibold text-primary-600">
          AirGap
        </NuxtLink>

        <nav aria-label="Navigation principale" class="hidden items-center gap-1 lg:flex">
          <NuxtLink
              v-for="item in desktopLinks"
              :key="item.to"
              :to="item.to"
              class="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              active-class="bg-accent text-foreground font-medium"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-1">
          <button
              type="button"
              class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              :aria-label="isDarkTheme ? 'Activer le thème clair' : 'Activer le thème sombre'"
              @click="toggleTheme"
          >
            <Sun v-if="isDarkTheme" class="h-5 w-5" />
            <Moon v-else class="h-5 w-5" />
          </button>

          <div class="relative hidden lg:block">
            <button
                type="button"
                class="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent"
                aria-haspopup="menu"
                :aria-expanded="isDropdownOpen"
                @click="toggleDropdown"
            >
              <span class="max-w-40 truncate">{{ user?.name || 'Mon compte' }}</span>
              <ChevronDown class="h-4 w-4 text-muted-foreground transition-transform" :class="{ 'rotate-180': isDropdownOpen }" />
            </button>

            <div
                v-if="isDropdownOpen"
                class="absolute right-0 mt-2 w-64 overflow-hidden rounded-lg border border-border bg-popover p-1 shadow-lg"
                role="menu"
            >
              <NuxtLink
                  to="/profile"
                  class="block rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent"
                  role="menuitem"
                  @click="isDropdownOpen = false"
              >
                Mon profil
              </NuxtLink>
              <NuxtLink
                  to="/about"
                  class="block rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent"
                  role="menuitem"
                  @click="isDropdownOpen = false"
              >
                À propos
              </NuxtLink>
              <div class="my-1 border-t border-border" />
              <div class="px-3 py-2">
                <p class="mb-2 text-xs font-medium text-muted-foreground">Couleur d'accent</p>
                <AccentPicker />
              </div>
              <div class="my-1 border-t border-border" />
              <button
                  type="button"
                  class="w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm text-negative transition-colors hover:bg-accent"
                  role="menuitem"
                  @click="logout"
              >
                Déconnexion
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>

    <nav
        aria-label="Navigation mobile"
        class="fixed bottom-0 left-0 z-50 w-full border-t border-border bg-background/95 backdrop-blur lg:hidden"
    >
      <div class="flex h-16 items-center justify-around pb-1">
        <NuxtLink
            v-for="item in mobileLinks"
            :key="item.to"
            :to="item.to"
            class="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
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
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowRightLeft, ChevronDown, Home, Moon, PieChart, Sun, User, Wallet } from 'lucide-vue-next'

const { loggedIn, user, clear: clearSession } = useUserSession()
const isDarkTheme = ref(false)
const isDropdownOpen = ref(false)

const desktopLinks = [
  { to: '/', label: 'Tableau de bord' },
  { to: '/transactions', label: 'Transactions' },
  { to: '/budget', label: 'Budgets' },
  { to: '/accounts', label: 'Comptes' },
  { to: '/settings', label: 'Paramètres' },
]

const mobileLinks = [
  { to: '/', label: 'Accueil', icon: Home },
  { to: '/transactions', label: 'Transactions', icon: ArrowRightLeft },
  { to: '/budget', label: 'Budgets', icon: PieChart },
  { to: '/accounts', label: 'Comptes', icon: Wallet },
  { to: '/profile', label: 'Profil', icon: User },
]

const closeDropdown = (event) => {
  if (isDropdownOpen.value && !event.target.closest('.relative')) {
    isDropdownOpen.value = false
  }
}

const toggleDropdown = () => {
  isDropdownOpen.value = !isDropdownOpen.value
}

async function logout() {
  await clearSession()
  await navigateTo('/login')
}

onMounted(() => {
  isDarkTheme.value = document.documentElement.classList.contains('dark')
  document.addEventListener('click', closeDropdown)
})

onUnmounted(() => {
  document.removeEventListener('click', closeDropdown)
})

function toggleTheme() {
  const html = document.documentElement
  if (html.classList.contains('dark')) {
    html.classList.remove('dark')
    isDarkTheme.value = false
    localStorage.setItem('theme', 'light')
  } else {
    html.classList.add('dark')
    isDarkTheme.value = true
    localStorage.setItem('theme', 'dark')
  }
}

watch(() => globalThis.location?.href, () => {
  isDropdownOpen.value = false
})
</script>
