# Fixtures Enable Banking

Réponses capturées le 2026-12-08 depuis l'environnement Sandbox d'Enable
Banking (app `AirGap Sandbox`, ASPSP Nordea FI), puis **assainies** avant
commit.

## Règles d'assainissement

- UID de comptes, `session_id` et `authorization_id` remplacés par des UUID
  stables et fictifs.
- IBAN remplacés par `FI0000000000000001` à `FI0000000000000003`.
- `identification_hash` / `identification_hashes` remplacés par des dérivés
  SHA-256 préfixés `fake:` puis encodés en base64 (même forme, valeurs
  fictives).
- Noms de comptes, créanciers, débiteurs, références et libellés remplacés.
- Montants, devises, dates, statuts, codes bancaires et types de solde
  conservés : ce sont les éléments utiles aux tests.
- `kid` de l'application et `psu_id_hash` remplacés.

Aucune clé privée, aucun JWT, aucune donnée personnelle réelle.

## Contenu

| Fichier | Origine |
| --- | --- |
| `application.json` | `GET /application` |
| `aspsps-fr.json` | `GET /aspsps?country=FR` (structure utile : nom, pays, auth, validité) |
| `auth.json` | `POST /auth` |
| `session.json` | `POST /sessions` (reconstruit depuis `GET /accounts/{uid}/details`) |
| `session-get.json` | `GET /sessions/{id}` |
| `account-details.json` | `GET /accounts/{uid}/details` |
| `balances.json` | `GET /accounts/{uid}/balances` |
| `balances-empty.json` | Cas 0 solde (synthétique) |
| `transactions.json` | `GET /accounts/{uid}/transactions` — 32 transactions `BOOK` |
| `transactions-empty.json` | Compte sans transaction (réel) |
| `error-401.json` | JWT invalide |
| `error-403.json` | Application inactive (réponse mockée, jamais capturée en Sandbox) |
| `error-429.json` | Limite de débit (réponse mockée) |
| `error-redirect-not-allowed.json` | `redirect_url` avec slash final |
| `error-access-denied.json` | Callback consentement annulé |
| `error-invalid-request.json` | Callback autorisation expirée |
| `error-bank-server.json` | Callback ASPSP en erreur (BBVA Sandbox) |

## Non capturé en Sandbox

- `403 application inactive` : impossible, les apps Sandbox sont activées
  automatiquement.
- `429` : non déclenché volontairement (risque de blocage temporaire).
- `0 compte` : nécessite un Mock ASPSP configuré à vide.
- Pagination `continuation_key` : Nordea renvoie tout en une page ; le Mock
  ASPSP renvoie des lots de 10.

Ces cas doivent être couverts par des réponses mockées dans #240 et #249.
