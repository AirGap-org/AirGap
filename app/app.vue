<template>
  <div class="app">
    <NuxtRouteAnnouncer/>
    <Header-navbar-components/>
    <main class="mx-auto w-full max-w-6xl font-sans">
      <NuxtPage/>
    </main>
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

  globalThis.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    if (!localStorage.getItem('theme')) {
      html.classList.toggle('dark', event.matches)
    }
  })
})
</script>
