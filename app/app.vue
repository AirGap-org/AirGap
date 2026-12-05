<template>
  <div>
    <NuxtRouteAnnouncer />
    <AppShell>
      <NuxtPage />
    </AppShell>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'

const { fetch: refreshSession } = useUserSession()
await callOnce(refreshSession)

const router = useRouter()
router.afterEach(async () => {
  await refreshSession()
})

onMounted(() => {
  const html = document.documentElement
  const savedTheme = localStorage.getItem('theme')

  if (savedTheme) {
    html.classList.toggle('dark', savedTheme === 'dark')
  } else {
    html.classList.toggle('dark', globalThis.matchMedia('(prefers-color-scheme: dark)').matches)
  }

  const savedAccent = localStorage.getItem('accent')
  if (savedAccent) {
    html.dataset.accent = savedAccent
  }

  const savedDensity = localStorage.getItem('density')
  if (savedDensity) {
    html.dataset.density = savedDensity
  }

  const savedSidebar = localStorage.getItem('sidebar')
  if (savedSidebar === 'collapsed') {
    html.dataset.sidebar = 'collapsed'
  }

  globalThis.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    if (!localStorage.getItem('theme')) {
      html.classList.toggle('dark', event.matches)
    }
  })
})
</script>
