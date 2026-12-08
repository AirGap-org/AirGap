# Migration 0012_bank_sync — plan de rollback

## Contenu de la migration

Ajouts uniquement (aucun `DROP`, aucun `NOT NULL` sans backfill) :

- 5 tables : `bankConnections`, `bankSessions`, `bankAccounts`,
  `bankAuthRequests`, `bankSyncRuns`.
- `transactions.source` (`varchar(16) NOT NULL DEFAULT 'manual'`) ;
- `transactions.externalId` (`varchar(128)`, nullable) ;
- index unique partiel `transactions_user_source_external_idx` sur
  `(userId, source, externalId) WHERE externalId IS NOT NULL`.

Les données existantes sont conservées : `source` prend la valeur `manual`,
`externalId` reste `NULL`.

## Avant déploiement

1. Sauvegarder la base :

   ```bash
   pg_dump --format=custom --file=airgap-avant-0012.dump "$NUXT_DATABASE_URL"
   ```

2. Vérifier l'espace disque et la durée de la migration sur une copie
   représentative (base migrée jusqu'à `0011` avec des données réelles
   anonymisées).

3. Appliquer sur une base de test :

   ```bash
   NUXT_DATABASE_URL="postgresql://.../airgap_test" npx drizzle-kit migrate
   ```

## Rollback SQL

À exécuter dans une transaction, après avoir arrêté la synchronisation
bancaire et l'application (ou au minimum les jobs d'écriture) :

```sql
BEGIN;

DROP INDEX IF EXISTS "transactions_user_source_external_idx";

ALTER TABLE "transactions" DROP COLUMN IF EXISTS "externalId";
ALTER TABLE "transactions" DROP COLUMN IF EXISTS "source";

DROP TABLE IF EXISTS "bankSyncRuns";
DROP TABLE IF EXISTS "bankAuthRequests";
DROP TABLE IF EXISTS "bankAccounts";
DROP TABLE IF EXISTS "bankSessions";
DROP TABLE IF EXISTS "bankConnections";

COMMIT;
```

Les tables sont supprimées dans l'ordre inverse des dépendances. Les
`DROP TABLE` sans `CASCADE` échouent volontairement si une dépendance
inattendue existe : dans ce cas, ne pas forcer, inspecter les contraintes.

## Ce que le rollback perd

- Toutes les connexions bancaires, sessions, comptes liés, demandes
  d'autorisation et traces de synchronisation.
- `transactions.externalId` : les identifiants externes ne peuvent pas être
  reconstruits sans une nouvelle synchronisation ; `importSignature` reste
  disponible comme secours pour la déduplication.
- `transactions.source` : l'information « manuel / bancaire » est perdue.

## Après rollback

1. Redémarrer l'application avec la version précédente (sans code bancaire).
2. Vérifier `npx drizzle-kit migrate` : la migration `0012` sera de nouveau
   proposée si la base est rejouée depuis `0011` ; ne pas la réappliquer si
   le rollback était volontaire.
3. Si nécessaire, restaurer la sauvegarde :

   ```bash
   pg_restore --clean --if-exists --dbname="$NUXT_DATABASE_URL" airgap-avant-0012.dump
   ```

## Validation effectuée

- Base vide : `0000` → `0012`, 16 tables, 13 migrations.
- Copie représentative (base à `0011` avec utilisateur, compte, budget,
  transaction) : migration appliquée sans perte, `source = 'manual'` sur la
  transaction existante, `externalId = NULL`.
- Contraintes et cascades couvertes par
  `tests/integration/bank-schema.test.ts` (8 tests).
