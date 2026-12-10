<template>
  <LegalPage
      title="Mentions légales"
      description="Éditeur, hébergement et informations légales de cette instance AirGap."
  >
    <LegalSection title="Éditeur du service">
      <p>
        Le service AirGap accessible à
        <span class="font-medium text-foreground">{{ instanceUrl }}</span>
        est édité par :
      </p>
      <LegalEditor />
      <p>
        Directeur de publication :
        <span class="font-medium text-foreground">{{ config.publicationDirector || 'Non renseigné' }}</span>.
      </p>
    </LegalSection>

    <LegalSection title="Hébergement">
      <p v-if="config.host">
        L'instance est hébergée par
        <span class="font-medium text-foreground">{{ config.host }}</span><span v-if="config.hostCountry"> ({{ config.hostCountry }})</span>.
      </p>
      <p v-else>
        L'hébergeur de cette instance n'est pas encore renseigné par l'opérateur.
      </p>
    </LegalSection>

    <LegalSection title="Propriété intellectuelle">
      <p>
        AirGap est un logiciel open source distribué sous licence GNU Affero General Public
        License version 3.0 (AGPL-3.0). Le code source est disponible librement sur le dépôt
        GitLab du projet.
      </p>
      <p>
        Les marques, logos et contenus tiers cités restent la propriété de leurs détenteurs
        respectifs et ne sont utilisés qu'à titre descriptif.
      </p>
      <a
          href="https://gitlab.com/airgap-app/AirGap"
          target="_blank"
          rel="noopener noreferrer"
          class="legal-link inline-flex"
      >
        Consulter le code source (GitLab)
      </a>
    </LegalSection>

    <LegalSection title="Responsabilité">
      <p>
        L'éditeur met à disposition un service de gestion de finances personnelles fourni
        « en l'état », sans garantie de disponibilité ni d'exactitude des informations
        affichées. Les données importées ou synchronisées restent sous la responsabilité de
        l'utilisateur.
      </p>
      <p>
        Cette instance ne constitue ni un service de conseil financier, ni un conseil fiscal
        ou juridique. Les informations présentées ne doivent pas être utilisées comme seule
        base d'une décision financière.
      </p>
    </LegalSection>

    <LegalSection title="Signalement et contact">
      <p v-if="emailHref">
        Pour signaler un contenu, un dysfonctionnement ou un problème de sécurité :
        <a :href="emailHref" class="legal-link">{{ config.email }}</a>.
      </p>
      <p v-else>
        Aucun email de contact n'est encore renseigné par l'opérateur de cette instance.
      </p>
      <p>
        Consultez également la
        <NuxtLink to="/confidentialite" class="legal-link">politique de confidentialité</NuxtLink>
        et les
        <NuxtLink to="/cgu" class="legal-link">conditions générales d'utilisation</NuxtLink>.
      </p>
    </LegalSection>
  </LegalPage>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'legal' })

const { config, instanceUrl, emailHref } = useLegalConfig()
</script>
