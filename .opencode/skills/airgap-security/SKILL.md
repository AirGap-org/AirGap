---
name: AirGap security
description: Checklist sécurité avant MR AirGap — isolation userId/IDOR, chiffrement, rate-limit, gestion des secrets et migrations destructives.
---

# AirGap — checklist sécurité

## Quand l'utiliser

- Avant d'ouvrir ou de sortir une MR du draft.
- Après ajout d'un endpoint, d'un service ou d'une requête Drizzle.
- Lors d'une revue de code touchant auth, comptes, transactions ou budgets.

## 1. Isolation des données

- Toute requête filtrée par `userId` ; jamais un `id` seul venu du client.
- Pour tout rattachement à un `accountId` fourni par le client, appeler
  `assertAccountOwnership` / `assertAccountsOwnership` (et les variantes
  `Available` pour refuser les comptes archivés) de
  `server/utils/ownership.ts`. La convention du projet renvoie 403 « non
  autorisé ».
- Vérifier les nouvelles routes dans `server/api/` : lecture, écriture,
  suppression, import CSV, comptes et budgets.
- Les tests IDOR existants (`tests/integration/*-idor.test.ts`) servent de
  modèle : ajouter un cas pour chaque nouvelle ressource.

## 2. Chiffrement et mots de passe

- `ENCRYPTION_KEY` doit rester stable tant que des données chiffrées existent ;
  ne jamais la régénérer sans script de ré-enchiffrement (`scripts/reencrypt.ts`).
- Descriptions et secrets 2FA : AES-256-GCM. Montants, dates et catégories ne
  sont pas chiffrés — ne pas prétendre le contraire.
- Mots de passe : bcrypt pour les nouveaux comptes, scrypt legacy accepté puis
  migré vers bcrypt au login.

## 3. Sessions et 2FA

- Cookie de session httpOnly ; révocation via `sessionVersion`.
- Ne pas contourner les middlewares `authenticated`, `guest`, `require-2fa`.
- Ne jamais renvoyer un secret TOTP ou un hash dans une réponse API.

## 4. Rate-limit et proxy

- `TRUST_PROXY_HEADERS=false` par défaut.
- N'activer `TRUSTED_PROXY_CIDRS` que derrière un proxy de confiance qui strip
  les en-têtes entrants (`CF-Connecting-IP`).
- Vérifier `RATE_LIMIT_MAX_ATTEMPTS` et `RATE_LIMIT_LOCKOUT_MINUTES` sur les
  routes de login/register.

## 5. Secrets et dépôt public

- `.env` ignoré ; ne jamais committer de clé, token, mot de passe ou dump.
- Le dépôt est public : ne pas y ajouter d'identifiants, de clés ni de détails
  d'infrastructure sensibles.
- Les secrets d'exploitation (SSH, registry) restent dans les variables GitLab
  protégées ou dans un coffre local ; ne jamais les recopier dans le repo, les
  skills ou la documentation.
- Vérifier les logs : aucune donnée personnelle, aucun secret.

## 6. Migrations

- Pas de `DROP` ni de `NOT NULL` sans backfill préalable sur une copie de base.
- Tester la migration sur une base représentative avant la prod (voir skill
  `airgap-migrations`).

## Critères de sortie

- Chaque nouvelle route a un test d'isolation ou une justification explicite.
- Aucun secret ni donnée sensible ajouté au repo ou aux logs.
- Les points ci-dessus sont vérifiés et les écarts documentés dans la MR.
- `airgap-checks` passe.
