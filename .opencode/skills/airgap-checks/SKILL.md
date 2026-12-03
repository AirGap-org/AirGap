---
name: AirGap checks
description: Vérifications qualité AirGap (lint, typecheck, npm audit, build, tests) — à lancer avant commit/MR ou pour diagnostiquer un pipeline rouge.
---

# AirGap — vérifications qualité

## Quand l'utiliser

- Avant un commit ou une MR.
- Quand le job `quality` ou `test` du pipeline GitLab est rouge.
- Après une mise à jour de dépendances.

Toutes les commandes se lancent depuis la racine du dépôt
(`/home/aldwin/Documents/AirGap`).

## Procédure (même ordre que le job `quality`)

```bash
cd /home/aldwin/Documents/AirGap

# Seulement si node_modules est absent ou désynchronisé
npm ci

npm run lint
npm run typecheck
npm audit --audit-level=high
npm run build
```

S'arrêter au premier échec : le job CI est séquentiel, les étapes suivantes ne
sont pas exécutées.

## Tests avec base de données

La base ciblée doit finir par `_test`, `_preview` ou `_ci` : les tests font un
`TRUNCATE`. Ne jamais pointer vers la prod.

```bash
# Première fois
docker run -d --name airgap-test-db \
  -e POSTGRES_USER=airgap \
  -e POSTGRES_PASSWORD=airgap_test_password \
  -e POSTGRES_DB=airgap_test \
  -p 127.0.0.1:55432:5432/postgres:18

# Fois suivantes
docker start airgap-test-db

export NUXT_DATABASE_URL="postgresql://airgap:airgap_test_password@127.0.0.1:55432/airgap_test"
export NUXT_APP_SECRET="fedcba9876543210fedcba9876543210"
export ENCRYPTION_KEY="0123456789abcdef0123456789abcdef"
export AI_ENABLED=false

npx drizzle-kit migrate
npm test
# ou uniquement les E2E HTTP :
npm run test:e2e
```

## Diagnostic des échecs connus

| Symptôme | Cause probable | Action |
|---|---|---|
| `npm audit --audit-level=high` échoue | vulnérabilités transitives (`cross-spawn`, `tar`, etc.) | `npm audit` pour lister, puis `npm audit fix`, relancer lint/typecheck/build/tests |
| `typecheck` échoue | types générés Nuxt obsolètes | `npx nuxt prepare` puis relancer |
| `npm test` refuse de démarrer | nom de base sans suffixe autorisé | renommer la base ou changer `NUXT_DATABASE_URL` |
| tests bloqués à la connexion | base Docker arrêtée | `docker start airgap-test-db` |
| build échoue sans message clair | `.env` local incomplet | comparer avec `.env.example` |

Le pipeline MR !212 échoue actuellement sur `quality` à cause de `npm audit`
(`cross-spawn` critique, `tar` haute). Ne pas confondre avec l'ancien problème
de quota CI (`ci_quota_exceeded`).

## Critères de sortie

- `lint`, `typecheck`, `audit`, `build` passent.
- `npm test` passe sur une base `*_test`, ou l'échec est expliqué et assumé.
- Aucun fichier généré (`.nuxt`, `.output`, `node_modules`) n'est ajouté au
  commit.
