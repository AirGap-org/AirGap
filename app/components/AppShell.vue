<template>
  <template v-if="!loggedIn">
    <slot />
  </template>

  <div v-else class="min-h-screen bg-background text-foreground">
    <!-- Sidebar desktop -->
    <aside
        class="fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-background transition-[width] duration-200 md:flex"
        :class="collapsed ? 'w-[76px]' : 'w-64'"
    >
      <div v-if="!collapsed" class="flex h-16 items-center gap-2 px-4">
        <NuxtLink to="/" class="text-base font-semibold tracking-tight text-foreground" aria-label="AirGap, accueil">
          AirGap
        </NuxtLink>
        <button
            type="button"
            class="ml-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Réduire la barre latérale"
            @click="toggleSidebar"
        >
          <PanelLeftClose class="h-4 w-4" />
        </button>
      </div>

      <div v-else class="flex h-16 items-center justify-center">
        <button
            type="button"
            class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Déployer la barre latérale"
            @click="toggleSidebar"
        >
          <PanelLeftOpen class="h-4 w-4" />
        </button>
      </div>

      <div v-if="!collapsed && accountFilterAvailable" class="px-3 pb-3">
        <p class="mb-1 px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Compte actif</p>
        <Select :model-value="selectedAccount" @update:model-value="setAccount">
          <SelectTrigger class="h-9 w-full bg-card" aria-label="Sélectionner un compte">
            <SelectValue placeholder="Tous les comptes" />
          </SelectTrigger>
          <SelectContent class="bg-popover">
            <SelectItem value="all" class="cursor-pointer">Tous les comptes</SelectItem>
            <SelectItem
                v-for="account in activeAccounts"
                :key="account.id"
                :value="account.id"
                class="cursor-pointer"
            >
              {{ account.accountName }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <nav aria-label="Navigation principale" class="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-2">
        <div v-for="section in sections" :key="section.label">
          <p v-if="!collapsed" class="mb-1 px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {{ section.label }}
          </p>
          <NuxtLink
              v-for="link in section.links"
              :key="link.to"
              :to="navTarget(link.to)"
              class="nav-link"
              :class="collapsed ? 'justify-center px-0' : ''"
              active-class="nav-link-active"
              :title="collapsed ? link.label : undefined"
          >
            <component :is="link.icon" class="h-4 w-4 shrink-0" />
            <span v-if="!collapsed">{{ link.label }}</span>
          </NuxtLink>
        </div>
      </nav>

      <div class="border-t border-border p-3">
        <div v-if="!collapsed" class="mb-3 flex items-center justify-between gap-2 px-1">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-foreground">{{ user?.name || 'Mon compte' }}</p>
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

        <button
            v-else
            type="button"
            class="mx-auto mb-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            :aria-label="isDark ? 'Activer le thème clair' : 'Activer le thème sombre'"
            @click="toggleTheme"
        >
          <Sun v-if="isDark" class="h-4 w-4" />
          <Moon v-else class="h-4 w-4" />
        </button>

        <div v-if="!collapsed" class="mb-3 px-1">
          <p class="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Palette</p>
          <ThemePicker />
        </div>

        <button
            type="button"
            class="nav-link w-full cursor-pointer"
            :class="collapsed ? 'justify-center px-0' : ''"
            :title="collapsed ? 'Déconnexion' : undefined"
            @click="logout"
        >
          <LogOut class="h-4 w-4 shrink-0" />
          <span v-if="!collapsed">Déconnexion</span>
        </button>
      </div>
    </aside>

    <!-- Content -->
    <div class="transition-[padding] duration-200" :class="collapsed ? 'md:pl-[76px]' : 'md:pl-64'">
      <header class="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur md:px-8">
        <button
            type="button"
            class="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Ouvrir la palette de commandes"
            @click="paletteOpen = true"
        >
          <Search class="h-4 w-4 shrink-0" />
          <span class="truncate">Rechercher…</span>
          <span class="kbd ml-auto hidden sm:inline-flex">⌘K</span>
        </button>

        <details v-if="accountFilterAvailable" class="relative shrink-0 md:hidden">
          <summary
              class="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden"
              aria-label="Changer de compte"
              title="Changer de compte"
          >
            <Wallet class="h-5 w-5" />
          </summary>
          <div class="absolute right-0 top-full z-50 mt-2 w-60 rounded-lg border border-border bg-popover p-1 shadow-xl">
            <p class="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Compte actif</p>
            <button
                type="button"
                class="flex w-full cursor-pointer items-center rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent"
                :class="selectedAccount === 'all' ? 'font-medium text-foreground' : 'text-muted-foreground'"
                @click="chooseMobileAccount('all', $event)"
            >
              Tous les comptes
            </button>
            <button
                v-for="account in activeAccounts"
                :key="account.id"
                type="button"
                class="flex w-full cursor-pointer items-center rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent"
                :class="selectedAccount === account.id ? 'font-medium text-foreground' : 'text-muted-foreground'"
                @click="chooseMobileAccount(account.id, $event)"
            >
              {{ account.accountName }}
            </button>
          </div>
        </details>

        <NuxtLink
            to="/profile"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:hidden"
            aria-label="Mon profil"
        >
          <User class="h-5 w-5" />
        </NuxtLink>
      </header>

      <main class="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 md:px-8 md:pb-10 md:pt-8">
        <slot />
      </main>
    </div>

    <!-- Bottom nav mobile -->
    <nav
        aria-label="Navigation mobile"
        class="fixed bottom-0 left-0 z-40 w-full border-t border-border bg-background/95 backdrop-blur md:hidden"
    >
      <div class="flex h-16 items-center justify-around pb-1">
        <NuxtLink
            v-for="item in mobileLinks"
            :key="item.to"
            :to="navTarget(item.to)"
            class="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            active-class="text-primary-600 font-medium"
        >
          <component :is="item.icon" class="h-5 w-5" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>

    <CommandPalette v-model="paletteOpen" @quick-add="openQuickAdd" />

    <TransactionModal
        v-model="quickAddOpen"
        @transaction-added="onQuickAdded"
        @transaction-updated="onQuickAdded"
    />

    <ToastViewport />
    <ConfirmDialog />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  ArrowRightLeft,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Search,
  Settings,
  Sun,
  Tag,
  User,
  Wallet,
} from 'lucide-vue-next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'

const { loggedIn, user, clear: clearSession } = useUserSession()
const route = useRoute()
const router = useRouter()

const isDark = ref(false)
const collapsed = ref(false)
const paletteOpen = ref(false)
const quickAddOpen = ref(false)
const dataVersion = useState('data-version', () => 0)

const { data: accountsData } = await useFetch('/api/accounts', { key: 'shell-accounts' })

const activeAccounts = computed(() => (accountsData.value?.accounts ?? []).filter((account) => !account.isArchived))
const accountScopedPaths = new Set(['/', '/transactions', '/budget'])
const accountFilterAvailable = computed(() => accountScopedPaths.has(route.path))
const selectedAccount = computed(() => {
  const value = route.query.account
  return typeof value === 'string' && value ? value : 'all'
})

const sections = [
  {
    label: 'Vue d\'ensemble',
    links: [{ to: '/', label: 'Tableau de bord', icon: LayoutDashboard }],
  },
  {
    label: 'Mouvements',
    links: [
      { to: '/transactions', label: 'Transactions', icon: ArrowRightLeft },
      { to: '/accounts', label: 'Comptes', icon: Wallet },
    ],
  },
  {
    label: 'Planification',
    links: [
      { to: '/budget', label: 'Budgets', icon: PieChart },
      { to: '/categories', label: 'Catégories', icon: Tag },
    ],
  },
  {
    label: 'Compte',
    links: [
      { to: '/settings', label: 'Paramètres', icon: Settings },
      { to: '/profile', label: 'Profil', icon: User },
    ],
  },
]

const mobileLinks = [
  { to: '/', label: 'Accueil', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: ArrowRightLeft },
  { to: '/budget', label: 'Budgets', icon: PieChart },
  { to: '/accounts', label: 'Comptes', icon: Wallet },
  { to: '/settings', label: 'Paramètres', icon: Settings },
]

function navTarget(path) {
  if (!accountFilterAvailable.value || selectedAccount.value === 'all') return path
  return { path, query: { account: selectedAccount.value } }
}

async function setAccount(value) {
  const query = { ...route.query }
  if (!value || value === 'all') {
    delete query.account
  } else {
    query.account = value
  }
  await router.replace({ query })
}

function chooseMobileAccount(value, event) {
  setAccount(value)
  const details = event?.currentTarget?.closest('details')
  if (details) details.open = false
}

function toggleSidebar() {
  collapsed.value = !collapsed.value
  document.documentElement.dataset.sidebar = collapsed.value ? 'collapsed' : 'expanded'
  localStorage.setItem('sidebar', collapsed.value ? 'collapsed' : 'expanded')
}

function toggleTheme() {
  const html = document.documentElement
  const next = !html.classList.contains('dark')
  html.classList.toggle('dark', next)
  isDark.value = next
  localStorage.setItem('theme', next ? 'dark' : 'light')
}

function openQuickAdd() {
  paletteOpen.value = false
  quickAddOpen.value = true
}

function onQuickAdded(payload) {
  if (!payload?.keepOpen) {
    quickAddOpen.value = false
  }
  dataVersion.value++
  refreshNuxtData()
}

async function logout() {
  await clearSession()
  await navigateTo('/login')
}

function onKeydown(event) {
  const target = event.target
  const typing = target && (
      target.tagName === 'INPUT'
      || target.tagName === 'TEXTAREA'
      || target.tagName === 'SELECT'
      || target.isContentEditable
  )

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    paletteOpen.value = true
    return
  }
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key === 'n') {
    event.preventDefault()
    openQuickAdd()
  } else if (event.key === '/') {
    event.preventDefault()
    paletteOpen.value = true
  }
}

function onSidebarChange() {
  collapsed.value = document.documentElement.dataset.sidebar === 'collapsed'
}

function onThemeChange() {
  isDark.value = document.documentElement.classList.contains('dark')
}

onMounted(() => {
  isDark.value = document.documentElement.classList.contains('dark')
  collapsed.value = document.documentElement.dataset.sidebar === 'collapsed'
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('airgap:sidebar', onSidebarChange)
  window.addEventListener('airgap:theme', onThemeChange)
})

onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('airgap:sidebar', onSidebarChange)
  window.removeEventListener('airgap:theme', onThemeChange)
})
</script>
