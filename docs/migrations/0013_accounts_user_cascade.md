# Migration 0013_accounts_user_cascade — plan de rollback

## Contenu de la migration

Une seule modification de contrainte, sans changement de données :

- `accounts.userId` → `users.id` passe de `ON DELETE NO ACTION` à
  `ON DELETE CASCADE`.

Elle complète les cascades bancaires de `0012_bank_sync` : la suppression d'un
utilisateur propriétaire de comptes AirGap ne bloque plus sur
`accounts_userId_users_id_fk` avant d'atteindre les tables bancaires.

Les autres rattachements au compte (`budgets`, `transactions`,
`senderRecipient`, associations de catégories) ne sont pas modifiés par cette
migration : la suppression en cascade d'un utilisateur complet reste couverte
par une issue de suivi.

## Avant déploiement

1. Sauvegarder la base :

   ```bash
   pg_dump --format=custom --file=airgap-avant-0013.dump "$NUXT_DATABASE_URL"
   ```

2. Appliquer sur une base de test migrée jusqu'à `0012` :

   ```bash
   NUXT_DATABASE_URL="postgresql://.../airgap_test" npx drizzle-kit migrate
   ```

## Rollback SQL

À exécuter dans une transaction, après avoir arrêté l'application :

```sql
BEGIN;

ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "accounts_userId_users_id_fk";
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_users_id_fk"
  FOREIGN KEY ("userId") REFERENCES "public"."users"("id")
  ON DELETE no action ON UPDATE no action;

COMMIT;
```

Le rollback ne supprime aucune ligne : il restaure uniquement l'ancien
comportement de la contrainte.

## Validation effectuée

- Base vide : `0000` → `0013`, contrainte recréée avec `confdeltype = 'c'`.
- Base de test existante à `0012` : migration `0013` appliquée en incrémental.
- `tests/integration/bank-schema.test.ts` : suppression d'un utilisateur avec
  deux comptes AirGap (dont un lié à un compte bancaire) et vérification que
  les comptes et toutes les tables bancaires sont vidés.
