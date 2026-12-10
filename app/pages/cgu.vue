<template>
  <LegalPage
      title="Conditions générales d'utilisation"
      description="Règles d'utilisation de cette instance AirGap et cadre de la connexion bancaire."
  >
    <LegalSection title="1. Éditeur du service">
      <p>
        Le service AirGap accessible à
        <span class="font-medium text-foreground">{{ instanceUrl }}</span>
        est édité par :
      </p>
      <LegalEditor />
    </LegalSection>

    <LegalSection title="2. Objet">
      <p>
        AirGap est une application open source de gestion de finances personnelles. Elle permet
        de suivre comptes, transactions, budgets et catégories, avec un import CSV et une
        connexion bancaire optionnelle en lecture seule via Enable Banking.
      </p>
    </LegalSection>

    <LegalSection title="3. Accès et âge minimum">
      <p>
        L'utilisation du service est réservée aux personnes âgées d'au moins 15 ans, conformément
        aux règles applicables au consentement numérique en France. Si vous êtes mineur, vous
        devez disposer de l'autorisation de votre représentant légal.
      </p>
      <p>
        L'accès nécessite la création d'un compte. Certaines fonctionnalités, comme la connexion
        bancaire, peuvent être désactivées par l'opérateur de l'instance.
      </p>
    </LegalSection>

    <LegalSection title="4. Compte utilisateur">
      <p>
        Vous êtes responsable de l'exactitude des informations fournies, de la confidentialité de
        votre mot de passe et de l'usage de votre compte. Activez l'authentification à deux
        facteurs pour renforcer la sécurité.
      </p>
      <p>
        Vous pouvez supprimer votre compte à tout moment depuis votre profil. Cette action
        supprime les données associées dans l'instance.
      </p>
    </LegalSection>

    <LegalSection title="5. Connexion bancaire optionnelle">
      <p>
        La connexion bancaire repose sur Enable Banking et sur le modèle BYO : vous créez votre
        propre application Enable Banking et fournissez son identifiant (App ID). Vous restez
        responsable du respect des conditions d'Enable Banking et des autorisations accordées par
        votre banque.
      </p>
      <p>
        Cette fonctionnalité est prévue pour un usage personnel : vos propres comptes, en tant que
        personne privée, et sans usage commercial. AirGap ne stocke pas vos identifiants bancaires
        et ne peut pas initier de paiement.
      </p>
      <p>
        Vous pouvez déconnecter votre banque à tout moment. Les transactions déjà importées sont
        conservées par défaut, sauf suppression explicite. La connexion peut être interrompue par
        votre banque, par Enable Banking ou par l'expiration du consentement PSD2 ; AirGap ne
        garantit pas la disponibilité continue de ce service tiers.
      </p>
    </LegalSection>

    <LegalSection title="6. Import CSV">
      <p>
        L'import CSV reste le chemin par défaut et ne dépend d'aucun service tiers. Vous êtes
        responsable de la qualité, de la confidentialité et de la légalité des fichiers importés.
      </p>
    </LegalSection>

    <LegalSection title="7. Disponibilité et maintenance">
      <p>
        Le service est fourni « en l'état », sans garantie de disponibilité. Des interruptions
        peuvent survenir pour maintenance, mise à jour ou incident. L'éditeur peut suspendre un
        compte en cas d'usage abusif ou de risque de sécurité.
      </p>
    </LegalSection>

    <LegalSection title="8. Limitation de responsabilité">
      <p>
        L'éditeur ne peut être tenu responsable des pertes indirectes, des décisions financières
        prises à partir des informations affichées, ni des interruptions liées aux services tiers
        (banque, Enable Banking, hébergeur, service IA).
      </p>
      <p class="font-medium text-foreground">
        AirGap n'est ni un conseiller financier, ni un conseiller fiscal ou juridique. Les
        informations affichées ne constituent pas un conseil en investissement et ne remplacent
        pas l'avis d'un professionnel.
      </p>
    </LegalSection>

    <LegalSection title="9. Données personnelles">
      <p>
        Le traitement des données est décrit dans la
        <NuxtLink to="/confidentialite" class="legal-link">politique de confidentialité</NuxtLink>.
        Vous disposez d'un export JSON et d'une suppression de compte depuis l'interface.
      </p>
    </LegalSection>

    <LegalSection title="10. Propriété intellectuelle">
      <p>
        AirGap est distribué sous licence open source GNU Affero General Public License version
        3.0 (AGPL-3.0). Les marques et contenus tiers restent la propriété de leurs détenteurs.
      </p>
    </LegalSection>

    <LegalSection title="11. Droit applicable">
      <p v-if="config.jurisdiction">
        Les présentes conditions sont soumises au droit suivant :
        <span class="font-medium text-foreground">{{ config.jurisdiction }}</span>. Tout litige
        relève des tribunaux compétents de ce ressort, sous réserve des règles impératives
        applicables aux consommateurs.
      </p>
      <p v-else>
        Les présentes conditions sont soumises au droit applicable au siège de l'éditeur. Tout
        litige relève des juridictions compétentes de ce ressort, sous réserve des règles
        impératives applicables aux consommateurs. Le droit applicable n'est pas encore précisé
        par l'opérateur de cette instance.
      </p>
    </LegalSection>

    <LegalSection title="12. Modifications">
      <p>
        Les conditions peuvent être modifiées pour refléter des changements du service ou de la
        réglementation. La date de dernière mise à jour est indiquée en haut de la page. L'usage
        continu du service vaut acceptation des conditions mises à jour.
      </p>
    </LegalSection>
  </LegalPage>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'legal' })

const { config, instanceUrl } = useLegalConfig()
</script>
