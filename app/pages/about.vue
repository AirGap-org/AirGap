<template>
  <div>
    <PageHeader title="À propos" description="Pourquoi AirGap existe." />

    <div class="max-w-2xl space-y-8">
      <section>
        <h2 class="text-lg font-semibold tracking-tight text-foreground">L'origine du projet</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
          AirGap est né d'une volonté simple : permettre une gestion de l'argent saine et inviolable. Grâce à une
          architecture chiffrée et locale, vous seul gardez le contrôle total sur vos finances.
        </p>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
          Je suis convaincu que la gestion de patrimoine doit être transparente et accessible à tous, sans compromis.
          C'est pourquoi j'ai conçu AirGap comme l'alternative open source aux solutions traditionnelles : pour vous
          libérer des abonnements coûteux et des regards indiscrets.
        </p>
      </section>

      <section class="border-t border-border pt-8">
        <h2 class="text-lg font-semibold tracking-tight text-foreground">La philosophie</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
          Contrairement aux géants du secteur, AirGap n'a pas été conçu pour générer du profit à tout prix, mais pour
          résoudre un problème personnel. Derrière ce code, il n'y a qu'une seule personne : un développeur passionné
          qui refusait de choisir entre gérer ses finances et protéger sa vie privée.
        </p>
      </section>

      <section class="border-t border-border pt-8">
        <h2 class="text-lg font-semibold tracking-tight text-foreground">Rejoindre la communauté</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
          AirGap est un projet vivant. Un bug, une idée d'amélioration ? Le code est ouvert, la discussion aussi.
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <a href="https://gitlab.com/Akahira/AirGap" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
            <Github class="h-4 w-4" aria-hidden="true" />
            GitLab
          </a>
          <a href="https://discord.gg/XD3B7bUUPC" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
            Discord
          </a>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Github } from 'lucide-vue-next'

useHead({ title: 'AirGap | À propos' })
</script>
