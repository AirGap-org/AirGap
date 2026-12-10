# AirGap - Vos finances ne regardent que vous.

[![pipeline status](https://gitlab.com/airgap-app/AirGap/badges/master/pipeline.svg)](https://gitlab.com/airgap-app/AirGap/-/commits/master)

AirGap est une application web open-source de gestion de finances personnelles :
comptes multiples, transactions, budgets, tableau de bord et catégorisation IA
optionnelle. Les données restent dans votre propre base PostgreSQL.

> **Dépôt officiel : [GitLab/airgap-app/AirGap](https://gitlab.com/airgap-app/AirGap).**
> GitHub n'est conservé que comme archive historique. Les issues, merge requests
> et pipelines se font exclusivement sur GitLab.

## Sommaire

- [Fonctionnalités](#-fonctionnalités)
- [Stack technique](#-stack-technique)
- [Démarrage local](#-démarrage-local)
- [Docker et production](#-docker-et-production)
- [Configuration](#-configuration)
- [Architecture](#-architecture)
- [Base de données](#-base-de-données)
- [Tests](#-tests)
- [CI/CD et déploiement](#-cicd-et-déploiement)
- [Sécurité](#-sécurité)
- [Contribuer](#-contribuer)

## ✨ Fonctionnalités

### Comptes et patrimoine

- Comptes multiples : compte courant, livrets (A, Jeune, LDDS, LEP, PEL, CEL),
  PEA, compte-titres, assurance-vie, crypto ou type personnalisé.
- Solde initial saisi à la création, solde courant calculé à partir des mouvements.
- Archivage des comptes inactifs sans perdre l'historique.
- Sélecteur de compte global dans la navigation et filtre par compte sur le
  tableau de bord.
- Espace Épargne : taux annuel, intérêts estimés sur 12 mois, projection,
  versements/retraits et évolution du solde.
- Connexion bancaire **optionnelle** en lecture seule via Enable Banking
  (modèle BYO) : synchronisation des comptes, soldes et transactions, avec
  reconnexion et déconnexion. L'import CSV reste le chemin par défaut.

### Transactions

- Création, modification et suppression de transactions.
- Recherche, filtres avancés (type, période, montant, catégories) et vues de
  filtres enregistrées localement.
- Actions groupées sur une sélection : catégorie, compte et type.
- Vue scindée liste / détail et navigation clavier.
- Import CSV de relevés bancaires avec détection des doublons.
- Catégorisation IA optionnelle, transaction par transaction ou en masse.
- Virements entre comptes : deux écritures liées, exclues des totaux de revenus
  et de dépenses.

### Budgets et catégories

- Budgets récurrents avec suivi des dépenses en temps réel.
- Chaque budget est rattaché à un compte : seules les transactions de ce compte
  sont comptées. Déplacer une transaction vers un autre compte la retire du
  budget d'origine.
- Catégories système fournies par défaut et catégories personnalisées.
- Catégories par type : dépense, revenu ou non catégorisé.

### Tableau de bord

- Patrimoine total, revenus et dépenses sur le mois, le trimestre ou l'année.
- Comparaison avec la période précédente.
- Graphique Sankey du cashflow, répartition par catégorie et évolution du solde.
- Filtrage de l'ensemble des indicateurs par compte.

### Compte et sécurité

- Authentification locale par email et mot de passe.
- OAuth Google et GitHub (optionnel, activé par configuration).
- Authentification à deux facteurs TOTP avec codes de secours à usage unique.
- Invalidation des sessions après changement sensible.
- Export JSON complet des données personnelles.
- Suppression du compte et des données associées.

### Interface

- Shell avec barre latérale repliable et palette de commandes (`Ctrl`/`⌘` + `K`).
- Thème clair, sombre ou système, palettes bicolores et densité réglable.
- Notifications avec annulation, confirmations accessibles et raccourcis clavier.
- Interface responsive, du mobile au desktop.
- PWA installable avec mise à jour automatique.

## 🧱 Stack technique

| Domaine | Technologie |
|---|---|
| Framework | Nuxt 4 / Vue 3 |
| UI | Nuxt UI 4, shadcn-nuxt, Tailwind CSS 4 |
| Base de données | PostgreSQL 18, Drizzle ORM |
| Authentification | Nuxt Auth Utils, bcrypt, TOTP |
| Graphiques | Unovis |
| Validation | Zod |
| Tests | Vitest, tests E2E HTTP |
| Déploiement | Docker, Docker Compose, GitLab CI/CD |
| PWA | `@vite-pwa/nuxt` |

## 🚀 Démarrage local

### Prérequis

- **Node.js >= 22.22.3**
- **npm**
- **Docker et Docker Compose** pour la base de données locale (ou un
  PostgreSQL 18 accessible)

### Installation

```bash
git clone https://gitlab.com/airgap-app/AirGap.git
cd AirGap
npm ci
cp .env.example .env
```

Générez les secrets obligatoires :

```bash
openssl rand -base64 32
```

Renseignez `NUXT_APP_SECRET` et `ENCRYPTION_KEY` dans `.env`. Les valeurs
d'exemple (zéros, mot de passe documenté, secret trop court) sont refusées au
démarrage.

Démarrez la base de données locale :

```bash
docker compose up -d db
```

Le fichier `docker-compose.yml` contient PostgreSQL (port `5432`) et Adminer
(port `8080`) ; `docker compose up -d db` ne démarre que la base. L'application
tourne avec `npm run dev`.

> En développement local, `NUXT_DATABASE_URL` doit pointer vers `localhost`.
> L'URL `postgres:5432` de `.env.example` ne fonctionne que depuis un conteneur
> du réseau Compose.

```env
NUXT_DATABASE_URL="postgresql://airgap:airgap123@localhost:5432/airgap_db"
```

Appliquez les migrations puis lancez le serveur :

```bash
npx drizzle-kit migrate
npm run dev
```

L'application est disponible sur <http://localhost:3000>.

### Commandes utiles

```bash
npm run dev          # serveur de développement
npm run build        # build de production
npm run preview      # prévisualisation du build
npm run lint         # ESLint
npm run typecheck    # vérification TypeScript
npm test             # tests unitaires, intégration et E2E
npm run test:e2e     # tests E2E uniquement
```

## 🐳 Docker et production

Le dépôt contient deux fichiers Compose :

- `docker-compose.yml` : base PostgreSQL et Adminer pour le développement.
- `docker-compose.prod.yml` : application, base de données et service IA, avec
  healthchecks et réseaux dédiés.

En production, les images sont publiées dans le registry GitLab :

- application : `registry.gitlab.com/airgap-app/airgap`
- service IA : `registry.gitlab.com/airgap-app/airgap-ai`

Utilisez toujours un **tag exact**, jamais `:latest`. Le conteneur applicatif
applique automatiquement les migrations au démarrage via `entrypoint.sh`, puis
expose `/api/health`.

`AIRGAP_BIND_ADDR` contrôle l'interface d'écoute du port 3000 :

- `127.0.0.1` (défaut) derrière un reverse proxy local ;
- `0.0.0.0` si Cloudflare atteint directement l'IP publique du serveur.

La procédure détaillée de déploiement et de rollback est décrite dans
[`AGENTS.md`](./AGENTS.md) et [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## ⚙️ Configuration

Toutes les variables sont documentées dans [`.env.example`](./.env.example).
Les principales :

| Variable | Requis | Description |
|---|---|---|
| `NUXT_DATABASE_URL` | oui | URL PostgreSQL utilisée par l'application et Drizzle |
| `NUXT_APP_SECRET` | oui | Secret de session, 32 caractères minimum |
| `ENCRYPTION_KEY` | oui | Clé AES-256-GCM, stable tant que des données chiffrées existent |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Compose | Identifiants de la base pour Docker Compose |
| `NUXT_OAUTH_GOOGLE_CLIENT_ID` / `_SECRET` | non | Active la connexion Google |
| `NUXT_OAUTH_GITHUB_CLIENT_ID` / `_SECRET` | non | Active la connexion GitHub |
| `AI_ENABLED` | non | `false` désactive l'IA au build / en dev |
| `NUXT_AI_ENABLED` | non | Override runtime de l'IA sur une image déjà buildée (`false` désactive) |
| `AIRGAP_AI_PREDICT_URL` / `NUXT_AI_PREDICT_URL` | non | URL du service de prédiction IA (aucun fallback public : vide = IA injoignable) |
| `NUXT_AI_PREDICT_MAX_ATTEMPTS` | non | Prédictions par utilisateur avant verrouillage (défaut : 120) |
| `NUXT_AI_PREDICT_LOCKOUT_MINUTES` | non | Durée du verrouillage des prédictions (défaut : 15) |
| `NUXT_BANK_SYNC_ENABLED` | non | `true` active la connexion bancaire (API + UI) au runtime |
| `NUXT_PUBLIC_APP_URL` | connexion bancaire | URL publique HTTPS utilisée pour construire le callback PSD2 |
| `NUXT_BANK_SYNC_API_BASE_URL` | non | Surcharge de l'API Enable Banking (mock local uniquement) |
| `NUXT_PUBLIC_BANK_FEEDBACK_URL` | non | Canal de feedback de la bêta (défaut : issue GitLab) |
| `TRUST_PROXY_HEADERS` | non | À activer uniquement derrière un proxy de confiance |
| `TRUSTED_PROXY_CIDRS` | non | CIDR des proxys autorisés (ex. passerelle Cloudflare) |
| `RATE_LIMIT_MAX_ATTEMPTS` | non | Tentatives avant verrouillage (défaut : 5) |
| `RATE_LIMIT_LOCKOUT_MINUTES` | non | Durée du verrouillage (défaut : 15) |
| `AIRGAP_BIND_ADDR` | production | Interface d'écoute du port 3000 |

### OAuth

Les boutons OAuth sont masqués tant que les clés ne sont pas configurées. Les
secrets sont lus à l'exécution, jamais intégrés à l'image.

Callbacks à déclarer chez le fournisseur :

- Google : `https://votre-domaine/auth/google`
- GitHub : `https://votre-domaine/auth/github`

### Service IA

La catégorisation IA est optionnelle. Quand elle est activée, les libellés de
transactions sont envoyés au service configuré par `AIRGAP_AI_PREDICT_URL`.
Mettez `AI_ENABLED=false` pour désactiver tout appel sortant en développement.

Sur une image déjà buildée (`.output`), `AI_ENABLED` n'est plus lu : utilisez
l'override runtime `NUXT_AI_ENABLED=false` (idem `NUXT_AI_PREDICT_URL` pour
l'URL). C'est la variable à définir dans le compose de production et dans les
scripts qui lancent `node .output/server/index.mjs`.

En production, `docker-compose.prod.yml` force l'URL interne
`http://airgap-ai:8000/predire` : le service n'est joignable que sur le réseau
Docker `airgap_ai_net` et aucun libellé ne transite par Internet.

Il n'existe aucun fallback public. Si aucune URL n'est configurée, les appels
IA sont désactivés : `POST /api/transactions/predict` répond `503` sans tentative
réseau et la catégorisation par lot laisse les transactions intactes.

Le quota de prédictions est configurable au runtime (sans rebuild) via
`NUXT_AI_PREDICT_MAX_ATTEMPTS` et `NUXT_AI_PREDICT_LOCKOUT_MINUTES`. Les réponses
`429` exposent un en-tête `Retry-After` en secondes.

« Catégoriser tout » utilise le endpoint batch `POST /api/transactions/classify`
(200 lignes par appel) puis applique les catégories via
`PATCH /api/transactions/bulk`, ce qui évite un appel IA par transaction.

### Connexion bancaire (Enable Banking)

Fonctionnalité **optionnelle**, désactivée par défaut. Elle repose sur le
modèle **BYO** : chaque utilisateur crée sa propre application Enable Banking
(gratuite en usage personnel) et fournit son App ID. AirGap génère le
certificat, chiffre la clé privée et guide l'utilisateur pas à pas. Aucun
contrat Enable Banking n'est détenu par l'opérateur.

Prérequis :

- instance accessible en **HTTPS** avec `NUXT_PUBLIC_APP_URL` défini ;
- accès sortant HTTPS vers `api.enablebanking.com:443` ;
- `NUXT_BANK_SYNC_ENABLED=true` au runtime (pilote l'API **et** l'UI) ;
- `ENCRYPTION_KEY` stable et sauvegardée : sa perte rend les clés bancaires
  chiffrées illisibles.

La connexion est en **lecture seule** : AirGap ne stocke jamais les identifiants
bancaires et ne peut pas déclencher de paiement. Le consentement PSD2 expire
après 90 à 180 jours ; l'interface propose alors de reconnecter la banque sans
perdre le rattachement des comptes.

La synchronisation est automatique : le premier import démarre dès la liaison du
compte, puis une tâche planifiée du serveur (toutes les heures, avec un
intervalle minimal de 6 h) met à jour soldes et transactions tant que l'instance
tourne. Une tentative est aussi faite à l'ouverture de l'application. Aucun
cron externe n'est nécessaire.

Documents utiles :

- [Guide utilisateur pas à pas](./docs/bank/guide-utilisateur.md)
- [Dépannage et codes d'erreur](./docs/bank/troubleshooting.md)
- [Rapport de bêta et critères go/no-go](./docs/bank/beta-report.md)
- [Modèle de politique de confidentialité](./docs/legal/privacy.md)
- [Modèle de conditions d'utilisation](./docs/legal/terms.md)

Pages légales servies par l'application (accessibles sans authentification) :
`/mentions-legales`, `/confidentialite` et `/cgu`. Leur contenu est aligné sur
le code et les informations de l'opérateur proviennent des variables
`NUXT_PUBLIC_LEGAL_*` (voir `.env.example`). Tant qu'un champ est vide, un
encart « à compléter » reste visible sur les pages.

Le funnel de la bêta s'agrège sans donnée sensible :

```bash
NUXT_DATABASE_URL="postgresql://..." npm run bank:funnel -- --days=30
```

Il produit les utilisateurs par étape, les conversions, les abandons, les durées
moyennes et les codes d'erreur. Aucun libellé de transaction, IBAN, App ID ou
clé n'est enregistré.

Le parcours in-app est disponible sur `/bank-sync`, avec un guide complet sur
`/bank-guide` et un bouton **Copier le diagnostic** (sans clé ni donnée
bancaire). L'import CSV reste disponible si la connexion n'est pas activée.

## 🏗️ Architecture

```text
app/
  assets/css/            styles globaux et thèmes
  components/            composants métier, charts et UI
  composables/           composables Vue partagés
  lib/                   utilitaires front (format, budgets, filtres)
  middleware/            authenticated, guest, require-2fa
  pages/                 pages Nuxt
server/
  api/                   endpoints Nitro
  middleware/            authentification, en-têtes, taille des requêtes
  plugins/               vérifications de démarrage
  routes/auth/           callbacks OAuth Google et GitHub
  services/              logique métier (comptes, budgets, dashboard...)
  utils/                 auth, chiffrement, rate-limit, ownership
shared/                  types et constantes partagés
drizzle/schema/          schéma Drizzle
drizzle-migrations/      migrations SQL versionnées
tests/                   unitaires, intégration et E2E
scripts/                 scripts d'exploitation
public/                  fichiers statiques et icônes PWA
```

Fichiers racine notables : `nuxt.config.js`, `drizzle.config.ts`, `Dockerfile`,
`entrypoint.sh`, `docker-compose.yml`, `docker-compose.prod.yml` et
`.gitlab-ci.yml`.

Points clés :

- toutes les requêtes sont filtrées par `userId` ;
- les rattachements à un `accountId` client passent par
  `server/utils/ownership.ts` ;
- les mots de passe utilisent bcrypt, avec migration transparente des anciens
  hashes scrypt au login ;
- les descriptions et secrets 2FA sont chiffrés en AES-256-GCM.

## 📊 Base de données

Le schéma Drizzle couvre notamment :

- `users` : comptes, fournisseur d'authentification, 2FA et version de session ;
- `accounts` : comptes, solde initial, taux d'épargne, devise et archivage ;
- `categories` : catégories système (`userId` nul) et personnalisées ;
- `transactions` : montant, date, type, description chiffrée et signature
  d'import ; les virements portent en plus `transferId`, `transferDirection` et
  `transferAccountId` ;
- `budgets` : enveloppes rattachées à un compte ;
- `senderRecipient` : émetteurs et destinataires ;
- `recurrences` : base pour les mouvements récurrents ;
- tables d'association : `assoTransactionsCategories`, `assoBudgetCategories`,
  `assoAccountsCategories`.

### Migrations

```bash
# Générer une migration après une modification du schéma
npm run db:generate

# Appliquer les migrations
npm run db:migrate

# Ouvrir Drizzle Studio
npx drizzle-kit studio
```

Une migration déjà appliquée ne doit jamais être modifiée : créez-en une
nouvelle. Les migrations destructives (`DROP`, `NOT NULL`) doivent être
précédées d'un backfill et testées sur une copie de base représentative.

### Scripts d'exploitation

| Commande | Usage |
|---|---|
| `npm run db:check-emails` | Détecte les doublons d'email avant une migration d'unicité |
| `npm run db:backfill-signatures` | Calcule les signatures d'import manquantes |
| `npm run db:reencrypt` | Ré-encrypte les données v1 vers le format courant |
| `npm run 2fa:reset -- email@exemple.fr` | Réinitialise la 2FA d'un compte bloqué (local/dev) |
| `scripts/reset-2fa.sh email@exemple.fr` | Idem en production, via le conteneur PostgreSQL |
| `scripts/backup-prod.sh` | Sauvegarde PostgreSQL compressée avec rétention |

Les scripts Node lisent `NUXT_DATABASE_URL`, et `ENCRYPTION_KEY` pour le
ré-encryptage.

#### Réinitialiser la 2FA

À utiliser quand un compte a la 2FA activée mais que l'utilisateur n'a plus
d'application d'authentification ni de code de secours.

```bash
# Local / développement
npm run 2fa:reset -- email@exemple.fr

# Production : copier le script sur le serveur (le répertoire de prod ne
# contient que le compose), puis l'exécuter.
scp scripts/reset-2fa.sh <serveur>:<PROD_DIR>/
ssh <serveur> 'cd <PROD_DIR> && ./reset-2fa.sh email@exemple.fr'
```

Sans copie du script, utiliser l'équivalent SQL ci-dessous directement dans le
conteneur `db` avec `docker compose exec -T db psql ...`.

La commande désactive la 2FA, supprime le secret TOTP et les codes de secours,
puis incrémente `session_version` pour invalider les sessions en attente.
L'utilisateur doit ensuite se déconnecter et se reconnecter.

Équivalent SQL :

```sql
UPDATE users
SET two_factor_enabled = false,
    two_factor_secret = NULL,
    session_version = session_version + 1,
    "updatedAt" = now()
WHERE email = 'email@exemple.fr';

DELETE FROM "twoFactorRecoveryCodes"
WHERE "userId" = (SELECT id FROM users WHERE email = 'email@exemple.fr');
```

La table `"twoFactorRecoveryCodes"` est créée par la migration `0011`. Si elle
est absente, appliquer les migrations (`npm run db:migrate` ou redémarrer le
conteneur applicatif, dont l'entrypoint exécute `drizzle-kit migrate`).

La vérification 2FA reste obligatoire à la connexion quand elle est activée :
ces commandes servent uniquement à récupérer un compte dont le second facteur
est perdu ou mal configuré.

## 🧪 Tests

⚠️ Les tests d'intégration vident la base ciblée (`TRUNCATE`). Le nom de la base
doit finir par `_test`, `_preview` ou `_ci`, sinon la suite refuse de démarrer.
Ne jamais pointer vers la production.

```bash
docker run -d --name airgap-test-db \
  -e POSTGRES_USER=airgap \
  -e POSTGRES_PASSWORD=airgap_test_password \
  -e POSTGRES_DB=airgap_test \
  -p 127.0.0.1:55432:5432 postgres:18

export NUXT_DATABASE_URL="postgresql://airgap:airgap_test_password@127.0.0.1:55432/airgap_test"
export NUXT_APP_SECRET="fedcba9876543210fedcba9876543210"
export ENCRYPTION_KEY="0123456789abcdef0123456789abcdef"
export AI_ENABLED=false

npx drizzle-kit migrate
npm test
```

La suite couvre les services, la sécurité (isolation `userId`, IDOR, rate-limit),
l'import, les virements, l'épargne, le dashboard et les parcours HTTP
d'inscription, connexion et CRUD. Les E2E sont exécutés avec `AI_ENABLED=false`.

## 🔁 CI/CD et déploiement

Le pipeline GitLab exécute :

- `quality` : lint, typecheck, `npm audit --audit-level=high` et build ;
- `test` : suite Vitest avec PostgreSQL 18 ;
- `build-image` : publication de l'image sur `master` et sur les tags ;
- `sync-compose`, puis déploiement **manuel** sur tag.

Ordre de déploiement d'un tag :

1. `sync-compose` dans le projet `AirGap` ;
2. `deploy-production` dans le projet `AirGap-AI` ;
3. `deploy-production` dans le projet `AirGap` : sauvegarde PostgreSQL,
   déploiement de l'image et vérification de `/api/health`.

Les variables CI/CD protégées et le rollback sont détaillés dans
[`CONTRIBUTING.md`](./CONTRIBUTING.md) et [`AGENTS.md`](./AGENTS.md).

## 🔒 Sécurité

- Isolation systématique des données par `userId` et vérification des
  rattachements (anti-IDOR).
- Validation des entrées côté serveur avec Zod.
- Mots de passe bcrypt, compatibilité scrypt migrée au login.
- Chiffrement AES-256-GCM des descriptions et secrets 2FA.
- 2FA TOTP, rate-limiting et verrouillage des tentatives d'authentification.
- En-têtes de sécurité, limite de taille des requêtes et secrets validés au
  démarrage.

⚠️ Derrière un reverse proxy, n'activez `TRUST_PROXY_HEADERS` que si le proxy
supprime le `X-Forwarded-For` entrant avant de poser le sien. Pour Cloudflare via
une passerelle privée, renseignez son CIDR dans `TRUSTED_PROXY_CIDRS`. Les
détails (multi-instance, Redis, sauvegardes, restauration) sont dans
[`AGENTS.md`](./AGENTS.md).

## 🤝 Contribuer

Le dépôt officiel est GitLab :

- code : <https://gitlab.com/airgap-app/AirGap>
- issues : <https://gitlab.com/airgap-app/AirGap/-/issues>
- merge requests : <https://gitlab.com/airgap-app/AirGap/-/merge_requests>

Les MR ciblent `master` et ne sont mergées qu'avec un pipeline vert. Les commits
et MR assistés par IA sont suffixés **`(IA)`**. Le workflow complet est décrit
dans [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## 📄 Licence

Ce projet est sous licence **AGPLv3**. Voir le fichier [LICENSE](./LICENSE).

## 🆘 Support

- Ouvrir une issue sur GitLab : <https://gitlab.com/airgap-app/AirGap/-/issues>
- Rejoindre la communauté Discord : <https://discord.gg/XD3B7bUUPC>

---

**AirGap** - Vos finances ne regardent que vous.
