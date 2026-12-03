---
name: AirGap migrations
description: Ajouter ou modifier une migration Drizzle pour AirGap — génération, relecture SQL, test sur copie de base, règles de numérotation.
---

# AirGap — migrations Drizzle

## Quand l'utiliser

- Ajout ou modification d'une table/colonne dans `drizzle/schema/`.
- Création d'une migration de données (backfill, normalisation).
- Relecture d'une migration avant merge ou déploiement.

## Procédure

1. Modifier le schéma dans `drizzle/schema/*.ts` (jamais la migration déjà
   appliquée).
2. Générer la migration :

   ```bash
   cd /home/aldwin/Documents/AirGap
   npx drizzle-kit generate
   ```

3. Vérifier le numéro : les migrations existantes vont de `0000` à `0008`.
   La prochaine est `0009_...`. **Ne jamais réutiliser** une migration d'une
   branche abandonnée.
4. Relire le SQL généré dans `drizzle-migrations/000N_*.sql` :
   - pas de `DROP`/`ALTER ... NOT NULL` sans backfill préalable ;
   - les colonnes existantes doivent avoir une valeur par défaut ou être
     remplies avant le passage en `NOT NULL` ;
   - les anciennes données doivent être rattachées (ex. `accountId` par défaut).
5. Tester sur une copie d'une base existante (jamais la prod) :

   ```bash
   # base de test dédiée, suffixe autorisé
   export NUXT_DATABASE_URL="postgresql://airgap:airgap_test_password@127.0.0.1:55432/airgap_test"
   npx drizzle-kit migrate
   ```

   Vérifier ensuite le backfill avec quelques `SELECT` ciblés.
6. Lancer les tests :

   ```bash
   export NUXT_APP_SECRET="fedcba9876543210fedcba9876543210"
   export ENCRYPTION_KEY="0123456789abcdef0123456789abcdef"
   export AI_ENABLED=false
   npm test
   ```

7. Mettre à jour `agent.md` si la migration change le modèle de données ou les
   limites connues.

## Règles spécifiques au chantier multi-comptes

- Migration de référence : `drizzle-migrations/0008_multi_accounts.sql`.
- `budgets.accountId` est passé en `NOT NULL` : toute nouvelle écriture doit
  fournir un compte.
- `transactions.accountId` reste nullable en DB, avec fallback sur le compte
  par défaut. Ne pas le passer en `NOT NULL` sans traiter ce fallback.
- Une nouvelle migration vient **après** `0008`, pas à la place.

## Critères de sortie

- Migration générée, relue et testée sur une base représentative.
- Backfill vérifié par requête.
- Suite de tests verte.
- Schéma, migration et éventuelle mise à jour de `agent.md` dans le même
  commit.
