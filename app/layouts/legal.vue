<template>
  <div class="flex min-h-screen flex-col bg-background text-foreground">
    <header class="border-b border-border">
      <div class="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
        <NuxtLink
            to="/"
            class="text-base font-semibold tracking-tight text-foreground"
            aria-label="AirGap, accueil"
        >
          AirGap
        </NuxtLink>
        <NuxtLink
            to="/"
            class="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Accéder à l'application
        </NuxtLink>
      </div>
    </header>

    <main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <slot />
    </main>

    <footer class="border-t border-border">
      <div class="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>AirGap — gestion de finances personnelles open source.</p>
        <nav aria-label="Liens légaux" class="flex flex-wrap gap-x-4 gap-y-2">
          <NuxtLink to="/mentions-legales" class="legal-link">Mentions légales</NuxtLink>
          <NuxtLink to="/confidentialite" class="legal-link">Confidentialité</NuxtLink>
          <NuxtLink to="/cgu" class="legal-link">CGU</NuxtLink>
        </nav>
      </div>
    </footer>
  </div>
</template>
