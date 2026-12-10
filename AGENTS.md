# Guide agent — AirGap

Ce fichier décrit les conventions utiles pour travailler sur AirGap avec un
agent. Il est public : ne jamais y ajouter de secret, d'identifiant ou de détail
d'infrastructure sensible.

## 1. Vue d'ensemble

AirGap est une application web open-source de gestion de finances personnelles :
transactions, catégories, budgets, comptes multiples, authentification locale /
OAuth / 2FA, catégorisation IA optionnelle, PWA et dashboard.

Stack :

- Nuxt 4 / Vue 3
- Nuxt UI + shadcn-vue / Tailwind CSS 4
- Drizzle ORM + PostgreSQL 18
- Nuxt Auth Utils
- Unovis pour les graphiques
- Vitest + tests E2E HTTP
- Docker / Docker Compose
- GitLab CI/CD

## 2. Dépôts

- **GitLab est la source de vérité** : https://gitlab.com/airgap-app/AirGap
- Les issues, merge requests et pipelines se font sur GitLab.
- GitHub n'est conservé que comme archive historique : ne pas y développer.

## 3. Environnement local

```bash
cd /home/aldwin/Documents/AirGap
npm ci
cp .env.example .env
```

Générer les secrets :

```bash
openssl rand -base64 32
```

Variables importantes (voir `.env.example`) :

```env
NUXT_DATABASE_URL=postgresql://...
NUXT_APP_SECRET=...
ENCRYPTION_KEY=...
AI_ENABLED=true|false
# Image buildée (.output) : NUXT_AI_ENABLED=false (AI_ENABLED n'est lu qu'au build)
NUXT_AI_ENABLED=
AIRGAP_AI_PREDICT_URL=http://airgap-ai:8000/predire
NUXT_AI_PREDICT_MAX_ATTEMPTS=120
NUXT_AI_PREDICT_LOCKOUT_MINUTES=15
TRUST_PROXY_HEADERS=false
TRUSTED_PROXY_CIDRS=
RATE_LIMIT_MAX_ATTEMPTS=5
RATE_LIMIT_LOCKOUT_MINUTES=15
AIRGAP_BIND_ADDR=127.0.0.1
NUXT_OAUTH_GOOGLE_CLIENT_ID=...
NUXT_OAUTH_GOOGLE_CLIENT_SECRET=...
NUXT_OAUTH_GITHUB_CLIENT_ID=...
NUXT_OAUTH_GITHUB_CLIENT_SECRET=...
```

Les secrets OAuth sont lus à l'exécution (`NUXT_OAUTH_*`), jamais bakés dans
l'image. Les boutons OAuth sont masqués si les clés sont absentes.

## 4. Commandes

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm test
npm run test:e2e
npx drizzle-kit migrate
npx drizzle-kit generate
```

Ordre des vérifications (comme le job `quality`) : `lint`, `typecheck`,
`npm audit --audit-level=high`, `build`, puis les tests.

## 5. Architecture

```text
app/
  pages/                 pages Nuxt
  components/            composants métier + UI
  middleware/            authenticated, guest, require-2fa
  lib/                   utilitaires front
server/
  api/                   endpoints Nitro
  routes/auth/           OAuth Google/GitHub
  services/              logique métier
  middleware/            auth, headers, taille requête
  utils/                 auth, crypto, rate-limit, ownership
drizzle/
  schema/                schéma Drizzle
drizzle-migrations/      migrations SQL
shared/                  constantes partagées
tests/                   unit, integration, e2e
scripts/                 scripts ops
```

Points clés :

- toutes les requêtes sont filtrées par `userId` ;
- les rattachements à un `accountId` client passent par
  `server/utils/ownership.ts` ;
- mots de passe : bcrypt, compatibilité scrypt legacy migrée au login ;
- descriptions et secrets 2FA : AES-256-GCM ;
- rate-limit en mémoire, support proxy via `TRUSTED_PROXY_CIDRS`.

## 6. Tests

La base ciblée doit finir par `_test`, `_preview` ou `_ci` : les tests font un
`TRUNCATE`. Ne jamais pointer vers la production.

```bash
# Base dédiée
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

Ne jamais lancer les tests contre la production.

## 7. Migrations

- Une migration existante ne se modifie jamais : en créer une nouvelle.
- Les migrations appliquées vont jusqu'à `0019_bank_sync_running_lock`.
- Pas de `DROP` ni de `NOT NULL` sans backfill préalable.
- Tester sur une copie de base représentative avant la production.
- `budgets.accountId` est `NOT NULL` ; `transactions.accountId` reste nullable
  avec fallback sur le compte par défaut.

Voir le skill `airgap-migrations`.

## 8. Conventions

- Interface en français.
- Commits et MRs assistés par IA : suffixe **`(IA)`**.
- MR vers `master`, pas de merge sans pipeline vert.
- Les mises à jour de dépendances passent par le bot Renovate
  (voir `docs/renovate.md`).
- Ne jamais committer de secrets.
- Tester la démo locale avant de proposer un déploiement.
- Ne pas ajouter de détails d'exploitation dans ce dépôt public.

## 9. Déploiement

Le déploiement se fait uniquement sur tag, jamais depuis une branche.

Ordre :

1. `sync-compose` (projet AirGap) ;
2. `deploy-production` du service IA si l'IA change ;
3. `deploy-production` de l'application.

Le job applicatif vérifie le service IA, sauvegarde PostgreSQL, déploie l'image
taguée et attend `/api/health`. Utiliser un tag exact, jamais `:latest`.

Voir le skill `airgap-deploy` pour la procédure et le rollback.

## 10. Sécurité

- Ne jamais committer `.env`, clé, token, mot de passe ou dump.
- `ENCRYPTION_KEY` doit rester stable tant que des données chiffrées existent.
- Ne jamais renvoyer un secret TOTP ou un hash dans une réponse API.
- Vérifier l'isolation `userId` et les IDOR sur chaque nouvelle route.
- Les secrets d'exploitation vivent hors du dépôt (variables GitLab protégées
  ou coffre local).
- L'activation 2FA doit rester atomique : `twoFactorEnabled` et les codes de
  secours sont écrits dans la même transaction. Un échec ne doit jamais laisser
  un compte activé sans codes.
- Un compte avec `twoFactorEnabled = true` mais sans secret valide reste bloqué
  (pas de fail-open). L'utilisateur est orienté vers l'administrateur et la
  procédure de réinitialisation documentée dans le README :
  `npm run 2fa:reset -- email` ou `scripts/reset-2fa.sh email` en production.

Voir le skill `airgap-security`.

## 11. Backlog utile

- #206 filtre des transactions par compte
- #207 détail solde initial / mouvements
- #208 budgets liés au compte
- #209 OAuth en local/démo
- #210 sélecteur de compte global du dashboard
- #211 graphiques dashboard dépendants du compte
- #212–#213 épargne (versements/retraits, intérêts)
- #214–#216 investissements (cours, évolution, dividendes)
