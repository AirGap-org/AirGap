# Spike Enable Banking — Sandbox

Statut : **GO** pour le mode « certificat généré par AirGap ».
Date : 2026-12-08.
Issue : #238.

## Objectif

Valider le modèle BYO (Bring Your Own application) et le mode où AirGap génère
lui-même la clé RSA et le certificat X.509, avant de construire le wizard
(#245–#247), le consentement (#242) et la synchronisation (#243).

## Environnement de test

- Application Enable Banking `AirGap Sandbox`, environnement `SANDBOX`
  (activation automatique).
- Redirect URL enregistrée : `http://localhost:3101/callback` (comparaison
  exacte, slash final significatif).
- Certificat auto-signé généré localement par
  `scripts/spike/generate-cert.sh` (RSA 4096, 365 jours, CN `AirGap Sandbox`).
- Aucune vraie donnée bancaire : données synthétiques des sandboxes ASPSP.
- Aucun secret commité : la clé privée reste dans `.data/spike/` (ignoré).

## Procédure

1. Générer la clé et le certificat :

   ```bash
   bash scripts/spike/generate-cert.sh
   # .data/spike/private.key  (secret)
   # .data/spike/public.crt   (public)
   ```

2. Enregistrer l'application sur https://enablebanking.com/cp/applications :
   - environnement `SANDBOX` ;
   - option **« Generate outside the browser and import public certificate »**
     (c'est ce mode que l'on veut valider ; l'option « browser » fait générer
     la clé par Enable Banking) ;
   - uploader `public.crt` ;
   - récupérer l'App ID (UUID).

3. Lancer le spike :

   ```bash
   export EB_APP_ID="<app-id>"
   export EB_PRIVATE_KEY_PATH=".data/spike/private.key"
   export EB_REDIRECT_URL="http://localhost:3101/callback"
   npx tsx scripts/spike/enable-banking-sandbox.ts
   ```

   Le script signe un JWT RS256 en `node:crypto`, ouvre un serveur local sur le
   port du callback et enchaîne `GET /application`, `GET /aspsps?country=FR`,
   `POST /auth`, `POST /sessions`, balances, transactions et les cas d'erreur.
   Les réponses brutes sont écrites dans `.data/spike/run/`.

   Si l'URL de redirection est distante (HTTPS), utiliser
   `--code=<code>` après avoir récupéré le code dans le navigateur.

4. Étapes séparées si besoin :

   ```bash
   npx tsx scripts/spike/enable-banking-sandbox.ts --step=application
   npx tsx scripts/spike/enable-banking-sandbox.ts --step=aspsps
   npx tsx scripts/spike/enable-banking-sandbox.ts --step=errors
   ```

## Résultats observés

| Appel | Résultat |
| --- | --- |
| `GET /application` | `200`, `environment: SANDBOX`, `active: true`, `services: [AIS, PIS]`, redirect URL exacte |
| `GET /aspsps?country=FR` | `200`, 3 ASPSP : BBVA, **Mock ASPSP**, Genome |
| `POST /auth` | `200`, `url`, `authorization_id`, `psu_id_hash` |
| Consentement Nordea (FI) | callback `200` avec `code` + `state` |
| `POST /sessions` | `200`, `session_id`, 3 comptes, `status: AUTHORIZED` |
| `GET /sessions/{id}` | `200`, `accounts_data` avec `identification_hash` |
| `GET /accounts/{uid}/balances` | `200`, `ITAV`, `ITBD`, `VALU` |
| `GET /accounts/{uid}/transactions` | `200`, 32 transactions `BOOK`, une seule page |
| Compte sans transaction | `200`, `{"transactions":[],"continuation_key":null}` |
| JWT invalide | `401`, `{"code":401,"message":"JWT is not valid"}` |
| Redirect URL avec slash final | `400`, `{"code":400,"message":"Redirect URI not allowed","error":"REDIRECT_URI_NOT_ALLOWED"}` |
| Consentement annulé | callback `error=access_denied`, `Cancelled by user` |
| Autorisation expirée | callback `error=invalid_request` |
| Sandbox BBVA indisponible | callback `error=server_error` |

### Format du certificat et du JWT

- Certificat X.509 auto-signé, clé RSA 4096, validité 365 jours. Le CN est
  libre ; Enable Banking utilise la clé publique, pas le CN.
- JWT `RS256` :
  - header : `typ: JWT`, `alg: RS256`, `kid: <App ID>` ;
  - payload : `iss: enablebanking.com`, `aud: api.enablebanking.com`,
    `iat`, `exp` (TTL 1 h dans le spike, maximum accepté 24 h).
- L'App ID se trouve dans le control panel, section *Applications*. C'est le
  `kid` du JWT.
- La redirect URL doit correspondre **caractère par caractère** à une URL
  enregistrée : un slash final différent est refusé (`REDIRECT_URI_NOT_ALLOWED`).
- En Sandbox, `http://localhost` est accepté. En production, l'HTTPS est
  attendu (à confirmer avec une app de production).

## Écarts et points d'attention pour l'implémentation

- Le solde « booked » est `balance_type: "ITBD"` chez Nordea, pas `CLAV`
  comme dans l'exemple de la documentation. Le service de synchronisation doit
  cibler `ITBD` avec fallback (`ITAV`, `VALU`).
- `transaction_id` peut être `null` : `entry_reference` est le seul identifiant
  stable. La déduplication de #243 doit utiliser `entry_reference` en priorité,
  puis `importSignature` en secours.
- `identification_hash` fait environ 120–140 caractères base64 : prévoir
  `varchar(255)` dans #239 (128 serait trop court).
- Le consentement Sandbox observé est de 24 h. Les ASPSP FR exposent
  `maximum_consent_validity: 15552000` (180 jours) ; la valeur réellement
  accordée dépend de la banque et de l'environnement.
- La pagination n'a pas été observée chez Nordea (32 transactions en une
  page). La documentation indique que le Mock ASPSP renvoie des lots de 10 :
  la pagination `continuation_key` reste à couvrir par mock dans #243.
- Un compte sans transaction est un cas normal, pas une erreur.
- Les noms de comptes peuvent contenir `;` (`Aino Salo;Tiina Salo`).
- Les montants sont des chaînes décimales (`"5.21"`), avec devise séparée.
- Les dates de transaction sont des dates simples (`YYYY-MM-DD`).
- Les achats en devise étrangère portent un objet `exchange_rate` ; le MVP
  reste en EUR et doit signaler les autres devises.
- `GET /sessions/{id}` renvoie `status`, `accounts`, `accounts_data`,
  `aspsp`, `psu_type`, `access`, `created`, `authorized`, `closed`.
- Les erreurs API suivent `{code, message, error, detail}` ; les erreurs de
  callback arrivent en query string (`error`, `error_description`, `state`).

## Décision

**GO** pour le mode « certificat généré par AirGap ». Le certificat local a été
accepté par Enable Banking, le JWT RS256 signé hors navigateur fonctionne, et
le flux AIS complet (auth → session → comptes → soldes → transactions) est
validé en Sandbox.

## Inconnues et limites restantes

- `403 application inactive` : non reproductible en Sandbox (activation
  automatique). À couvrir par mock dans #240/#249.
- `429` : non déclenché volontairement pour éviter un blocage temporaire du
  Sandbox. À couvrir par mock et par le client de #240.
- `0 compte` : nécessiterait un Mock ASPSP configuré sans compte dans le
  control panel. À couvrir par mock.
- HTTPS en production : le Sandbox accepte `http://localhost` ; la production
  exigera une URL HTTPS accessible. À confirmer lors de la première app live.
- La limite de débit exacte d'Enable Banking n'est pas documentée dans le
  spike ; le client de #240 applique un backoff et respecte `Retry-After`.

## Sécurité et fixtures

- `private.key` n'est jamais lu en dehors du script, jamais loggé, jamais
  committé. `.data/` est ignoré par git.
- Les fixtures de `tests/fixtures/enableBanking/` sont assainies : UID, IBAN,
  empreintes, noms, références et libellés remplacés par des valeurs stables.
- Les erreurs `access_denied`, `invalid_request` et `server_error` ont été
  capturées pendant le spike ; `403` et `429` seront fabriquées dans les tests
  unitaires de #240/#249.
