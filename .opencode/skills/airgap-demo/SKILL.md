---
name: AirGap demo
description: Relancer la démo locale AirGap (base Docker airgap-demo-db + serveur sur le port 3100) pour valider une fonctionnalité.
---

# AirGap — démo locale

## Quand l'utiliser

- Valider une fonctionnalité avant merge ou déploiement.
- Montrer le chantier multi-comptes.
- Reproduire un bug d'interface en local.

## Procédure

```bash
cd /home/aldwin/Documents/AirGap

# 1. Démarrer la base de démo
docker start airgap-demo-db

# 2. Rebuilder si le code a changé (sinon réutiliser .output existant)
npm run build

# 3. Lancer le serveur de démo
NUXT_DATABASE_URL="postgresql://airgap:airgap_demo_password@127.0.0.1:55433/airgap_demo" \
NUXT_APP_SECRET="fedcba9876543210fedcba9876543210" \
ENCRYPTION_KEY="0123456789abcdef0123456789abcdef" \
AI_ENABLED=false PORT=3100 HOST=127.0.0.1 \
NUXT_AI_ENABLED=false \
node .output/server/index.mjs
```

Ouvrir http://localhost:3100.

## Accès

- Compte : `demo@airgap.local` / `Demo123456!`
- Données attendues : 4 comptes, 6 transactions, 2 budgets.
- Base Docker : `airgap-demo-db`, base `airgap_demo`, port `55433`.

Ces identifiants et secrets sont **de test uniquement**. Ne jamais les réutiliser
en production.

## Vérifications rapides

- `/api/health` répond.
- La page `/accounts` affiche les 4 comptes.
- Le dashboard affiche le patrimoine total.
- Les transactions et budgets sont rattachés à un compte.

## Pièges

- Si le port 3100 est déjà pris : arrêter l'ancien processus
  (`ss -ltnp | grep 3100`).
- Si la base ne démarre pas : `docker logs airgap-demo-db`.
- Si les données ont été modifiées pendant les tests, le dire avant de
  conclure — il n'y a pas de script de seed documenté pour restaurer l'état.
- Un `.output` obsolète donne une démo qui ne reflète pas le code courant :
  rebuild après tout changement serveur ou page.
