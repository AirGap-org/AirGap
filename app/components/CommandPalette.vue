<template>
  <div v-if="modelValue" class="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]">
    <div class="fixed inset-0 bg-black/40 backdrop-blur-sm" @click="close" />

    <div
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
        class="relative w-full max-w-lg overflow-hidden rounded-xl border border-border bg-popover shadow-2xl"
    >
      <div class="flex items-center gap-2 border-b border-border px-4">
        <Search class="h-4 w-4 text-muted-foreground" />
        <input
            ref="inputRef"
            v-model="query"
            type="text"
            class="h-12 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-0"
            placeholder="Rechercher ou lancer une action…"
            aria-label="Rechercher ou lancer une action"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="runActive"
            @keydown.esc.prevent="close"
        >
        <span class="kbd">esc</span>
      </div>

      <ul class="max-h-80 overflow-y-auto p-2" role="listbox">
        <li v-for="(item, index) in filtered" :key="item.id" role="option" :aria-selected="index === active">
          <button
              type="button"
              class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-foreground transition-colors"
              :class="index === active ? 'bg-accent' : ''"
              @mouseenter="active = index"
              @click="run(item)"
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0 text-muted-foreground" />
            <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
            <span v-if="item.hint" class="shrink-0 text-xs text-muted-foreground">{{ item.hint }}</span>
          </button>
        </li>
        <li v-if="!filtered.length" class="px-3 py-8 text-center text-sm text-muted-foreground">
          Aucun résultat.
        </li>
      </ul>

      <div class="flex items-center justify-between border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        <span>↑↓ naviguer · ↵ ouvrir</span>
        <span>AirGap</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowRightLeft,
  CircleHelp,
  LayoutDashboard,
  PieChart,
  Plus,
  Search,
  Settings,
  Tag,
  User,
  Wallet,
} from 'lucide-vue-next'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'quick-add'])

const router = useRouter()
const query = ref('')
const active = ref(0)
const inputRef = ref(null)

const navigation = [
  { id: 'nav-home', label: 'Tableau de bord', hint: 'Aller', icon: LayoutDashboard, to: '/' },
  { id: 'nav-transactions', label: 'Transactions', hint: 'Aller', icon: ArrowRightLeft, to: '/transactions' },
  { id: 'nav-accounts', label: 'Comptes', hint: 'Aller', icon: Wallet, to: '/accounts' },
  { id: 'nav-budgets', label: 'Budgets', hint: 'Aller', icon: PieChart, to: '/budget' },
  { id: 'nav-categories', label: 'Catégories', hint: 'Aller', icon: Tag, to: '/categories' },
  { id: 'nav-settings', label: 'Paramètres', hint: 'Aller', icon: Settings, to: '/settings' },
  { id: 'nav-profile', label: 'Profil', hint: 'Aller', icon: User, to: '/profile' },
  { id: 'nav-about', label: 'À propos', hint: 'Aller', icon: CircleHelp, to: '/about' },
]

const actions = [
  { id: 'action-add', label: 'Nouvelle transaction', hint: 'Action', icon: Plus, action: 'quick-add' },
]

const items = computed(() => [...actions, ...navigation])

const filtered = computed(() => {
  const value = query.value.trim().toLowerCase()
  if (!value) return items.value
  return items.value.filter((item) => item.label.toLowerCase().includes(value))
})

watch(() => props.modelValue, async (open) => {
  if (open) {
    query.value = ''
    active.value = 0
    await nextTick()
    inputRef.value?.focus()
  }
})

watch(filtered, () => {
  active.value = 0
})

function move(step) {
  if (!filtered.value.length) return
  active.value = (active.value + step + filtered.value.length) % filtered.value.length
}

function runActive() {
  const item = filtered.value[active.value]
  if (item) run(item)
}

function run(item) {
  close()
  if (item.action === 'quick-add') {
    emit('quick-add')
    return
  }
  if (item.to) {
    router.push(item.to)
  }
}

function close() {
  emit('update:modelValue', false)
}
</script>
