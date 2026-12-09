# Migration 0017_transactions_sync_run — plan de rollback

## Contenu de la migration

Ajouts uniquement (aucun `DROP`, aucun `NOT NULL` sans backfill) :

- `transactions.syncRunId` (`uuid`, nullable, FK `bankSyncRuns.id`
  `ON DELETE SET NULL`) ;
- index `transactions_user_sync_run_idx` sur `(userId, syncRunId)`.

Les transactions existantes conservent `syncRunId = NULL` : elles ne sont
jamais concernées par l’annulation d’un lot d’import.

## Avant déploiement

1. Sauvegarder la base :

   ```bash
   pg_dump --format=custom --file=airgap-avant-0017.dump "$NUXT_DATABASE_URL"
   ```

2. Appliquer sur une base de test dont le nom finit par `_test`, `_preview`
   ou `_ci` :

   ```bash
   NUXT_DATABASE_URL="postgresql://.../airgap_test" npx drizzle-kit migrate
   ```

## Rollback SQL

À exécuter dans une transaction, après avoir arrêté les synchronisations
bancaires :

```sql
BEGIN;

DROP INDEX IF EXISTS "transactions_user_sync_run_idx";

ALTER TABLE "transactions" DROP COLUMN IF EXISTS "syncRunId";

COMMIT;
```

## Ce que le rollback perd

- Le rattachement des transactions importées à leur lot de synchronisation.
- La possibilité d’annuler un lot ciblé : le bouton « Annuler le lot »
  disparaît avec la colonne.

Les transactions elles-mêmes, les comptes bancaires et les connexions sont
conservés.

## Après rollback

1. Redémarrer la version précédente, qui ignore `syncRunId`.
2. Ne pas réappliquer `0017` si le rollback était volontaire.
3. En cas de besoin, restaurer la sauvegarde :

   ```bash
   pg_restore --clean --if-exists --dbname="$NUXT_DATABASE_URL" airgap-avant-0017.dump
   ```

## Validation effectuée

- Base de test migrée de `0016` à `0017` sans erreur.
- Tests d’intégration `bank-sync.test.ts` : annulation d’un lot, conservation
  des saisies manuelles, idempotence et isolation `userId`.
- Tests E2E : import puis annulation via `DELETE /api/bank/enablebanking/sync/runs/{id}`.
