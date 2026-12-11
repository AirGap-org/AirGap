# Guide utilisateur — connexion bancaire

Ce guide décrit le parcours pas à pas pour relier une banque à AirGap avec
Enable Banking. La connexion est **optionnelle**, **en lecture seule** et
**réversible**. L'import CSV reste disponible à tout moment.

> Durée estimée : 15 minutes. Aucun identifiant bancaire n'est saisi dans
> AirGap et aucun paiement ne peut être déclenché.

## 1. Comprendre les deux connexions

Le parcours crée **deux choses distinctes** :

1. **Votre compte Enable Banking** : un compte personnel sur
   [enablebanking.com](https://enablebanking.com), gratuit pour un usage
   personnel. AirGap ne voit jamais ce mot de passe.
2. **Votre connexion bancaire PSD2** : dans le panel Enable Banking,
   « Activate by linking accounts » ouvre le site de votre banque et autorise
   la lecture des comptes. C'est cette autorisation qui expire après 90 à
   180 jours selon la banque.

AirGap ne conserve que la clé privée de votre application Enable Banking,
chiffrée avec `ENCRYPTION_KEY`, et les données nécessaires à l'affichage de vos
comptes.

## 2. Créer le compte Enable Banking

1. Ouvrez [enablebanking.com](https://enablebanking.com) et créez un compte
   avec votre adresse email.
2. Validez l'email si Enable Banking le demande.
3. Revenez dans AirGap, ouvrez **Connexion bancaire**, puis cochez
   « J'ai créé mon compte ».

## 3. Créer l'application Enable Banking

1. Dans la console Enable Banking, créez une application.
2. Choisissez l'environnement :
   - **Sandbox** pour découvrir le parcours sans argent réel ;
   - **Production** pour vos vrais comptes.
3. Reportez l'**URL de retour** affichée par AirGap dans le champ
   `redirect_url` / « Redirect URLs » de l'application. L'URL doit être
   identique, au caractère près.
4. Renseignez l'email RGPD, la politique de confidentialité et les conditions
   d'utilisation demandés par Enable Banking (voir `docs/legal/`).
5. Activez l'application et le service **AIS** (Account Information Service).
6. Copiez l'**App ID** dans AirGap. AirGap génère le certificat et chiffre la
   clé privée ; vous n'avez pas besoin de manipuler le `.pem` (le mode expert
   reste disponible pour les utilisateurs avancés).

> L'URL de retour est construite à partir de `NUXT_PUBLIC_APP_URL`. En
> production, elle doit être en HTTPS et correspondre exactement à l'URL
> déclarée chez Enable Banking.

## 4. Autoriser la lecture des comptes

1. Dans le panel Enable Banking, ouvrez « Activate by linking accounts ».
2. Choisissez votre banque et validez l'authentification forte (SCA) sur le
   site de la banque.
3. Sélectionnez **au moins un compte** à partager.
4. Revenez dans AirGap et cochez « J'ai lié mes comptes ».

Si aucun compte n'apparaît, relancez l'étape 3 et vérifiez que la banque est
disponible pour votre pays.

## 5. Vérifier la configuration

AirGap vérifie automatiquement :

- la clé privée et le certificat ;
- l'environnement (Sandbox ou Production) ;
- la présence de l'URL de retour ;
- l'activation de l'application ;
- l'autorisation du service AIS.

Chaque erreur affiche une action concrète. Le bouton **Copier le diagnostic**
donne un résumé sans clé ni donnée bancaire à transmettre au support.

## 6. Choisir les comptes, l'historique et le mapping

- **Comptes** : tous sélectionnés par défaut.
- **Historique** : 90 jours par défaut (30, 90 ou 180 jours), ou **« Depuis ma
  dernière transaction »** pour reprendre au lendemain du dernier mouvement du
  compte rattaché. Choisissez cette option si vous avez déjà importé un relevé
  CSV : l'import ne recouvrira pas l'historique existant.
- **Compte AirGap cible** : nouveau compte par défaut, ou compte existant.
- **Catégorie** : les transactions importées restent non catégorisées.

Le solde du compte est affiché pour vous aider à vérifier le rattachement.

Si des transactions existent déjà sur la période demandée, l'import automatique
est mis en pause et un avertissement invite à vérifier le rattachement : créer
un nouveau compte alors que l'historique existe déjà compterait les mouvements
deux fois.

Dès votre retour de la banque, l'import démarre automatiquement avec ces
valeurs par défaut : inutile de cliquer. Pour rattacher les comptes autrement ou
choisir un autre historique, **annulez le lot** puis relancez l'import manuel.

## 7. Importer et vérifier le résultat

AirGap importe les soldes et les transactions, sans doublon. Le résultat
indique :

- le nombre de comptes et de transactions importés ;
- les comptes ignorés (devise non prise en charge, compte non partagé) ;
- la possibilité d'**annuler le lot** ;
- les liens **Voir mes transactions** et **Ajouter une banque**.

## 8. Après la connexion

- **Synchronisation automatique** : une tâche planifiée du serveur met à jour
  les comptes toutes les 6 heures tant que l'instance AirGap tourne. Une
  tentative est aussi faite à l'ouverture de l'application, sans jamais
  dépasser une synchronisation toutes les 6 heures.
- **Synchroniser** : import manuel, limité à 4 fois par jour.
- **Reconnecter** : renouvelle le consentement sans perdre le rattachement des
  comptes ni dupliquer les transactions.
- **Déconnecter** : révoque l'accès côté Enable Banking. Les transactions
  déjà importées sont conservées par défaut ; l'option de suppression est
  proposée.

## 9. Revenir à l'import CSV

L'import CSV ne nécessite aucune configuration et reste le chemin par défaut.
Depuis la page **Transactions**, choisissez **Importer un CSV**. La connexion
bancaire peut rester active ou être déconnectée sans impact sur les écritures
déjà présentes.

## 10. Vie privée

- Les identifiants bancaires ne transitent jamais par AirGap.
- La clé privée Enable Banking est chiffrée en AES-256-GCM avec
  `ENCRYPTION_KEY`.
- Les échanges de données bancaires passent par l'API Enable Banking.
- Aucun contrat bancaire n'est détenu par l'opérateur d'AirGap : chaque
  utilisateur crée sa propre application (modèle BYO).
- La suppression du compte AirGap supprime les données bancaires associées.

Pour les modèles de documents légaux, voir `docs/legal/privacy.md` et
`docs/legal/terms.md`.
