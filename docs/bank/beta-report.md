# Rapport de bêta — connexion bancaire

Ce document sert de modèle pour la bêta fermée (10 utilisateurs, dont au moins
3 non techniques) avant la GA. Il ne doit contenir aucune donnée bancaire,
personnelle ou secrète : uniquement des agrégats.

La préparation, le déploiement et le suivi opérationnel sont décrits dans
[`beta-runbook.md`](./beta-runbook.md).

## 1. Cadre de la bêta

| Élément | Valeur |
|---|---|
| Version / tag déployé | [TAG] |
| Période | [DÉBUT] → [FIN] |
| Nombre d'invités | [N] |
| Profils non techniques | [N] |
| Environnement Enable Banking | Sandbox / Production |
| Feature flag | `NUXT_BANK_SYNC_ENABLED=true` |

## 2. Métriques du tunnel

Commande :

```bash
NUXT_DATABASE_URL="postgresql://..." npm run bank:funnel -- --days=30
```

| Étape | Utilisateurs | Conversion | Abandon | Durée moyenne |
|---|---:|---:|---:|---:|
| Enregistrement de l'application | | — | — | |
| Vérification réussie | | | | |
| Consentement lancé | | | | |
| Callback réussi | | | | |
| Mapping affiché | | | | |
| Synchronisation réussie | | | | |

## 3. Erreurs principales

| Étape | Code | Occurrences | Action corrective | Statut |
|---|---|---:|---|---|
| | | | | |

## 4. Frictions observées

Pour chaque friction : description, nombre d'utilisateurs concernés, correctif
appliqué (code, documentation ou parcours).

1. [FRICTION 1]
2. [FRICTION 2]
3. [FRICTION 3]

## 5. Retours qualitatifs

- Compréhension des deux connexions : [OUI/NON, verbatims]
- Autonomie sans support : [N]/[N]
- Qualité du diagnostic : [OUI/NON]
- Problèmes de sécurité ou de confidentialité : [AUCUN / DÉTAIL]

## 6. Incidents et rollback

| Date | Incident | Impact | Action | Rollback |
|---|---|---|---|---|
| | | | | |

Rappel : le rollback se fait en repassant `NUXT_BANK_SYNC_ENABLED=false` puis
en redéployant le tag précédent si nécessaire. Les transactions déjà importées
restent intactes.

## 7. Critères go / no-go GA

- [ ] Taux de réussite du parcours ≥ [CIBLE] % (recommandé : 70 %).
- [ ] Aucun blocage de sécurité ou de confidentialité.
- [ ] Les 3 frictions principales sont corrigées ou documentées.
- [ ] Les erreurs `EB_*` / `BANK_*` ont une action compréhensible.
- [ ] Le diagnostic ne contient aucune donnée sensible.
- [ ] L'import CSV et les comptes existants ne sont pas impactés.
- [ ] Un test manuel avec une vraie banque est concluant.
- [ ] La documentation et le support sont à jour.
- [ ] La CI est verte avec le flag on et off.

## 8. Décision

- [ ] GO GA
- [ ] GO sous conditions : [CONDITIONS]
- [ ] NO-GO : [MOTIF ET PLAN]

Décision prise le [DATE] par [RESPONSABLE].
