---
name: AirGap deploy
description: Déployer une version d'AirGap en production — tag, image registry, sync-compose, ordre app/IA, health check et rollback.
---

# AirGap — déploiement production

## Quand l'utiliser

- Publication d'un tag `vX.Y.Z`.
- Déploiement manuel de l'app ou du service IA.
- Vérification ou rollback d'une version en production.

## Préconditions

- La démo locale a été validée (voir skill `airgap-demo`).
- La MR est mergée sur `master` et les vérifications passent (voir
  `airgap-checks`).
- Les secrets ne sont jamais dans le repo : ils vivent dans les variables
  GitLab protégées et/ou un coffre local, jamais dans la documentation.

## Procédure — tag et image

1. Créer le tag sur `master` :

   ```bash
   git switch master
   git pull
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

   Si le quota CI est épuisé, pousser sans pipeline :

   ```bash
   git push -o ci.skip origin vX.Y.Z
   ```

2. Si `build-image` est bloqué, construire et pousser l'image manuellement :

   ```bash
   docker build -t registry.gitlab.com/airgap-app/airgap:vX.Y.Z .

   DOCKER_CONFIG=$(mktemp -d)
   export DOCKER_CONFIG
   docker login registry.gitlab.com -u <user> --password-stdin
   docker push registry.gitlab.com/airgap-app/airgap:vX.Y.Z
   ```

   Le token doit être un deploy token avec `write_registry`, jamais commité.

3. Vérifier les références registry dans `docker-compose.prod.yml` et
   `README.md` : aucun chemin `registry.gitlab.com/akahira/...` ne doit rester.

## Procédure — déploiement

Ordre obligatoire :

1. `sync-compose` dans le projet AirGap (copie le compose sur le serveur) ;
2. `deploy-production` dans AirGap-AI **si l'IA change** ;
3. `deploy-production` dans AirGap.

Le job app doit : vérifier que l'IA est healthy sur `airgap_ai_net`, faire un
backup PostgreSQL, pull l'image taguée, redémarrer uniquement `airgap`, puis
attendre `/api/health`.

## Vérification

```bash
curl -s https://airgap.aldwin-weber.fr/api/health
```

Attendu : réponse saine, pas de 5xx. Vérifier ensuite le login et une page
métier (dashboard, transactions).

## Rollback

1. Identifier le tag précédent connu bon.
2. Relancer `deploy-production` avec ce tag (ou repointer `AIRGAP_IMAGE` dans
   le compose).
3. Si la migration est en cause, restaurer le backup PostgreSQL créé avant le
   déploiement — ne jamais tenter de « dé-migrer » à la main en prod.

## Garde-fous

- Jamais de déploiement depuis une branche ou un commit non taggé.
- Jamais de `:latest` comme version de production.
- Ne pas exposer le port 3000 directement ; trafic via la passerelle privée.
- En cas de doute, ne pas déployer : demander validation.
