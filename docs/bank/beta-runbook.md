# Runbook — bêta fermée de la connexion bancaire

Ce document décrit la mise en place et le suivi de la bêta fermée de la
connexion bancaire (milestone `v1.5`, issue #251). Il complète :

- `docs/bank/guide-utilisateur.md` pour le parcours utilisateur ;
- `docs/bank/troubleshooting.md` pour les codes d'erreur ;
- `docs/bank/beta-report.md` pour le rapport de bêta et la décision go/no-go.

La bêta est **optionnelle** : le flag reste désactivé par défaut sur toute
instance qui ne participe pas à la bêta.

## 1. Périmètre

| Élément | Valeur cible |
|---|---|
| Durée | 7 à 30 jours |
| Participants | 10 utilisateurs, dont au moins 3 non techniques |
| Environnement Enable Banking | Sandbox puis Production sur un sous-ensemble |
| Banques | Au moins 3 banques françaises différentes |
| Données collectées | Événements `bankEvents` agrégés uniquement |

Aucune donnée bancaire ou personnelle ne doit figurer dans le rapport, les
tickets ou les échanges de support. Voir la section 6.

## 2. Prérequis techniques

Avant de déployer le tag de bêta :

- [ ] L'instance est accessible en **HTTPS** (`NUXT_PUBLIC_APP_URL` défini).
- [ ] `ENCRYPTION_KEY` est stable et sauvegardée : sa perte rend les clés
      bancaires chiffrées illisibles.
- [ ] Le serveur a un accès sortant HTTPS vers `api.enablebanking.com:443`.
- [ ] `NUXT_BANK_SYNC_ENABLED=true` est positionné dans l'environnement
      d'exécution (le flag pilote l'API **et** l'UI).
- [ ] `NUXT_PUBLIC_APP_URL` correspond exactement à l'origine utilisée pour
      construire l'URL de retour.
- [ ] L'URL de retour `/api/bank/enablebanking/callback` est déclarée telle
      quelle dans les `redirect_urls` de chaque application Enable Banking.
- [ ] Le service AIS est activé dans la console Enable Banking.
- [ ] Un backup PostgreSQL récent est disponible avant le déploiement.

Vérification de la configuration runtime :

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://votre-instance/api/bank/enablebanking/status
# 401 sans session : la route existe et le flag est actif.
# 404 : le flag est désactivé ou la route n'est pas exposée.
```

## 3. Tag de bêta

La bêta se déploie sur un tag de pré-release : il ne met pas à jour le tag
Docker `latest` et ne vaut pas GA.

```bash
git switch master
git pull
git tag v1.5.0-beta.1
git push origin v1.5.0-beta.1
```

Le pipeline du tag exécute `quality`, `test`, `build-image`, puis
`sync-compose` et `deploy-production` (procédure détaillée dans le skill
`airgap-deploy` de l'agent). Toujours utiliser un tag exact, jamais `latest`.

Après déploiement :

```bash
curl -s https://votre-instance/api/health
```

Attendu : réponse saine, sans 5xx. Vérifier ensuite le login, la page Comptes,
la carte « Automatiser mes relevés » et l'ouverture de `/bank-sync`.

## 4. Activation pour les bêta-testeurs

1. Positionner `NUXT_BANK_SYNC_ENABLED=true` dans l'environnement de
   l'instance de bêta, puis redémarrer le service applicatif.
2. Vérifier que `/settings` affiche la section « Connexion bancaire » et que
   `/bank-sync` répond.
3. Envoyer à chaque participant le guide `docs/bank/guide-utilisateur.md` et le
   canal de feedback (`NUXT_PUBLIC_BANK_FEEDBACK_URL`).
4. Rappeler les limites : lecture seule, BYO Enable Banking, import CSV
   toujours disponible.

Le canal de feedback par défaut est le modèle d'issue GitLab
`.gitlab/issue_templates/bank_beta.md`. Les tickets doivent être qualifiés avec
l'étape et le code d'erreur, jamais avec un IBAN ou un libellé de transaction.

## 5. Suivi du tunnel

Les événements sont agrégés dans la table `bankEvents` (étape, issue, durée,
code d'erreur stable) :

```bash
NUXT_DATABASE_URL="postgresql://..." npm run bank:funnel -- --days=30
```

Contrôles quotidiens pendant la bêta :

- [ ] Taux de réussite par étape (enregistrement, vérification, consentement,
      callback, mapping, synchronisation).
- [ ] Principaux codes d'erreur `BANK_*` / `EB_*` et leur action corrective.
- [ ] Abandons et durée médiane par étape.
- [ ] Aucun événement ne contient de donnée bancaire ou personnelle.

Les événements sont des agrégats : ils ne remplacent pas un retour qualitatif.
Prévoir un échange court avec chaque participant non technique.

## 6. Confidentialité et support

- Ne jamais demander d'identifiant bancaire, de mot de passe ou de code 2FA.
- Ne jamais coller un IBAN complet, un libellé de transaction ou une clé
  privée dans un ticket.
- Le diagnostic affiché par l'application ne contient que des codes et des
  métadonnées non sensibles.
- En cas de doute sur une fuite, désactiver le flag immédiatement (section 7)
  puis prévenir l'opérateur de l'instance.

## 7. Incident et rollback

1. Repasser `NUXT_BANK_SYNC_ENABLED=false` et redémarrer l'application : l'UI
   et les routes bancaires disparaissent, les transactions déjà importées
   restent intactes.
2. Si nécessaire, redéployer le tag précédent connu bon.
3. Si une migration est en cause, restaurer le backup PostgreSQL pris avant le
   déploiement. Ne jamais tenter de « dé-migrer » à la main en production.
4. Consigner l'incident dans `docs/bank/beta-report.md` (date, impact, action,
   rollback), sans donnée sensible.

## 8. Décision go / no-go

Remplir `docs/bank/beta-report.md` à la fin de la période, puis valider :

- [ ] Taux de réussite du parcours ≥ 70 %.
- [ ] Aucun blocage de sécurité ou de confidentialité.
- [ ] Les 3 frictions principales sont corrigées ou documentées.
- [ ] Les erreurs `EB_*` / `BANK_*` ont une action compréhensible.
- [ ] Le diagnostic ne contient aucune donnée sensible.
- [ ] L'import CSV et les comptes existants ne sont pas impactés.
- [ ] Un test manuel avec une vraie banque est concluant.
- [ ] La documentation et le support sont à jour.
- [ ] La CI est verte avec le flag actif et désactivé.

Décision :

- [ ] **GO GA** → tag `v1.5.0` et clôture de l'issue #251.
- [ ] **GO sous conditions** → correctifs puis nouveau tag de bêta.
- [ ] **NO-GO** → consigner le motif et le plan de correction.
