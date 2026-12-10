<template>
  <LegalPage
      title="Politique de confidentialité"
      description="Quelles données cette instance AirGap traite, pourquoi et pendant combien de temps."
  >
    <LegalSection title="1. Responsable du traitement">
      <p>
        Le responsable du traitement des données de l'instance accessible à
        <span class="font-medium text-foreground">{{ instanceUrl }}</span> est :
      </p>
      <LegalEditor />
      <p v-if="emailHref">
        Pour toute question relative à vos données :
        <a :href="emailHref" class="legal-link">{{ config.email }}</a>.
      </p>
    </LegalSection>

    <LegalSection title="2. Données traitées">
      <p>AirGap stocke dans la base de l'instance :</p>
      <ul class="list-disc space-y-1 pl-5">
        <li>
          <span class="font-medium text-foreground">Données de compte</span> : adresse email, nom,
          mot de passe haché, préférences d'affichage ;
        </li>
        <li>
          <span class="font-medium text-foreground">Données financières saisies</span> : comptes,
          transactions, budgets, catégories ;
        </li>
        <li>
          <span class="font-medium text-foreground">Données de connexion bancaire</span> (optionnelle) :
          nom de la banque, comptes, soldes, transactions et identifiants de session PSD2 ;
        </li>
        <li>
          <span class="font-medium text-foreground">Secrets techniques</span> : clé privée Enable
          Banking chiffrée, empreinte de clé et certificat public.
        </li>
      </ul>
      <p>
        AirGap ne stocke jamais vos identifiants bancaires et ne peut pas initier de paiement.
        La connexion bancaire est strictement en lecture seule.
      </p>
    </LegalSection>

    <LegalSection title="3. Finalités et bases légales">
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-left text-sm">
          <thead>
            <tr class="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <th class="py-2 pr-4 font-medium">Finalité</th>
              <th class="py-2 font-medium">Base légale</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr>
              <td class="py-2 pr-4">Fournir le service de gestion de finances personnelles</td>
              <td class="py-2">Exécution du contrat</td>
            </tr>
            <tr>
              <td class="py-2 pr-4">Sécuriser les comptes (2FA, limitation des tentatives)</td>
              <td class="py-2">Intérêt légitime</td>
            </tr>
            <tr>
              <td class="py-2 pr-4">Synchroniser les comptes bancaires (optionnel)</td>
              <td class="py-2">Consentement</td>
            </tr>
            <tr>
              <td class="py-2 pr-4">Répondre aux demandes de support</td>
              <td class="py-2">Intérêt légitime</td>
            </tr>
          </tbody>
        </table>
      </div>
    </LegalSection>

    <LegalSection title="4. Connexion bancaire Enable Banking">
      <p>
        La connexion bancaire est optionnelle et repose sur le modèle BYO : vous créez votre
        propre application Enable Banking et fournissez son identifiant (App ID). AirGap génère
        et chiffre la clé privée, puis interroge l'API Enable Banking pour lire vos comptes et
        transactions.
      </p>
      <p>
        Enable Banking agit comme agrégateur PSD2 et dispose de sa propre politique de
        confidentialité :
        <a href="https://enablebanking.com" target="_blank" rel="noopener noreferrer" class="legal-link">enablebanking.com</a>.
        Les données bancaires transitent par ses services et ne sont jamais revendues par
        l'opérateur d'AirGap.
      </p>
      <p>
        Vous pouvez déconnecter votre banque à tout moment depuis l'interface. Les transactions
        déjà importées sont conservées par défaut, avec une option de suppression.
      </p>
    </LegalSection>

    <LegalSection title="5. Destinataires et sous-traitants">
      <ul class="list-disc space-y-1 pl-5">
        <li>
          <span class="font-medium text-foreground">Hébergeur</span> :
          {{ config.host || 'non renseigné' }}<span v-if="config.hostCountry"> ({{ config.hostCountry }})</span>.
        </li>
        <li>
          <span class="font-medium text-foreground">Enable Banking</span> (si la connexion bancaire
          est activée) : agrégateur PSD2, selon sa propre politique de confidentialité.
        </li>
        <li>
          <span class="font-medium text-foreground">Service de catégorisation IA</span> (si activé
          par l'opérateur) : reçoit uniquement le libellé et le montant d'une transaction, jamais
          les identifiants bancaires, l'IBAN, le solde ou les données de compte. Sur cette
          instance, le service est hébergé sur le réseau interne.
        </li>
      </ul>
      <p>Aucune donnée n'est vendue ni transmise à des fins publicitaires.</p>
    </LegalSection>

    <LegalSection title="6. Durées de conservation">
      <ul class="list-disc space-y-1 pl-5">
        <li>Compte : jusqu'à sa suppression par l'utilisateur.</li>
        <li>Transactions, budgets et catégories : jusqu'à leur suppression ou celle du compte.</li>
        <li>Données bancaires et secrets techniques : jusqu'à la déconnexion de la banque ou la suppression du compte.</li>
        <li>
          Journaux techniques : gérés par l'hébergeur, sans contenu bancaire ni libellé de
          transaction, selon sa politique de conservation.
        </li>
      </ul>
    </LegalSection>

    <LegalSection title="7. Sécurité">
      <ul class="list-disc space-y-1 pl-5">
        <li>Chiffrement AES-256-GCM des libellés, secrets 2FA et clés bancaires avec <code class="font-mono text-[12px]">ENCRYPTION_KEY</code> ;</li>
        <li>mots de passe hachés avec bcrypt (compatibilité scrypt migrée à la connexion) ;</li>
        <li>isolation des données par utilisateur sur chaque requête ;</li>
        <li>authentification à deux facteurs TOTP optionnelle, avec codes de secours ;</li>
        <li>limitation des tentatives sur les routes sensibles ;</li>
        <li>cookie de session scellé, <code class="font-mono text-[12px]">HttpOnly</code>, <code class="font-mono text-[12px]">SameSite=Lax</code>, <code class="font-mono text-[12px]">Secure</code> en HTTPS ;</li>
        <li>en-têtes de sécurité HTTP et limitation de la taille des requêtes.</li>
      </ul>
      <p>
        La clé <code class="font-mono text-[12px]">ENCRYPTION_KEY</code> doit être sauvegardée
        séparément et rester stable tant que des données chiffrées existent. Sa perte rend les
        données chiffrées illisibles.
      </p>
    </LegalSection>

    <LegalSection title="8. Vos droits">
      <p>
        Vous disposez des droits d'accès, de rectification, d'effacement, de limitation,
        d'opposition et de portabilité. L'application fournit directement un export JSON de vos
        données et la suppression de votre compte depuis votre profil.
      </p>
      <p v-if="emailHref">
        Pour toute demande :
        <a :href="emailHref" class="legal-link">{{ config.email }}</a>.
      </p>
      <p>
        Vous pouvez également introduire une réclamation auprès de l'autorité de contrôle
        compétente, par exemple la
        <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" class="legal-link">CNIL</a>
        en France.
      </p>
    </LegalSection>

    <LegalSection title="9. Cookies et stockage local">
      <p>
        AirGap utilise uniquement un cookie de session nécessaire à l'authentification. Il est
        scellé, inaccessible au JavaScript de la page (<code class="font-mono text-[12px]">HttpOnly</code>),
        limité à <code class="font-mono text-[12px]">SameSite=Lax</code>, marqué
        <code class="font-mono text-[12px]">Secure</code> en HTTPS et expire après 30 jours.
      </p>
      <p>
        Le thème, la palette, la densité et l'état de la barre latérale sont enregistrés dans le
        <code class="font-mono text-[12px]">localStorage</code> de votre navigateur. Ces
        préférences ne contiennent aucune donnée financière et ne sont pas transmises au serveur.
      </p>
      <p>Aucun cookie publicitaire, de suivi ou de mesure d'audience n'est déposé par défaut.</p>
    </LegalSection>

    <LegalSection title="10. Modifications">
      <p>
        Cette politique peut être mise à jour pour refléter des changements du service ou de la
        réglementation. La date de dernière mise à jour est indiquée en haut de la page.
      </p>
      <p>
        Voir aussi les
        <NuxtLink to="/cgu" class="legal-link">conditions générales d'utilisation</NuxtLink>.
      </p>
    </LegalSection>
  </LegalPage>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'legal' })

const { config, instanceUrl, emailHref } = useLegalConfig()
</script>
