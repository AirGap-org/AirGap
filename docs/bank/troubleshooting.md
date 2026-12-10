# Dépannage — connexion bancaire

Ce tableau reprend les blocages les plus fréquents. Le code d'erreur est affiché
dans le wizard et dans le diagnostic copiable.

## Erreurs de configuration

| Code / symptôme | Cause probable | Action |
|---|---|---|
| `EB_KEY_INVALID` | Clé privée illisible, certificat absent ou mauvais format | Recréez la configuration en mode assisté, ou collez une clé PEM PKCS#8 valide |
| `EB_APP_ID_TAKEN` | App ID déjà associé à une autre connexion AirGap | Utilisez l'App ID de votre propre application Enable Banking |
| `EB_UNAUTHORIZED` / `401` | App ID, certificat ou environnement incorrect | Vérifiez que l'App ID, le certificat et l'environnement (Sandbox/Production) correspondent |
| URL de retour absente | L'URL n'est pas déclarée dans Enable Banking | Recopiez l'URL affichée par AirGap, au caractère près |
| Application inactive | L'application n'est pas activée dans la console | Activez l'application et le service AIS |
| `BANK_APP_URL_INVALID` | `NUXT_PUBLIC_APP_URL` absente ou invalide | Renseignez une URL complète en HTTPS en production |
| `BANK_API_URL_INVALID` | `NUXT_BANK_SYNC_API_BASE_URL` invalide | Corrigez la variable ou laissez-la vide |

## Consentement et comptes

| Code / symptôme | Cause probable | Action |
|---|---|---|
| `BANK_CONSENT_INVALID_STATE` | Lien expiré, déjà utilisé ou state invalide | Relancez la connexion depuis AirGap |
| `BANK_CONSENT_CANCELLED` | Autorisation refusée dans la banque | Relancez quand vous êtes prêt |
| `BANK_CONSENT_INVALID` | La banque n'a pas renvoyé de code | Relancez la connexion |
| `EB_NO_ACCOUNTS` | Aucun compte partagé | Ouvrez « Activate by linking accounts » et sélectionnez un compte |
| `EB_CONSENT_EXPIRED` | Consentement PSD2 expiré | Cliquez sur « Reconnecter » |
| `BANK_ACCOUNT_NOT_FOUND` | Compte inconnu ou appartenant à un autre utilisateur | Rechargez la liste des comptes |
| `BANK_SYNC_UNSUPPORTED_CURRENCY` | Compte hors EUR | Seuls les comptes en euros sont synchronisés dans cette version |

## Synchronisation

| Code / symptôme | Cause probable | Action |
|---|---|---|
| `BANK_SYNC_IN_PROGRESS` | Une synchronisation est déjà en cours | Patientez quelques instants |
| `BANK_SYNC_RATE_LIMITED` | Quota de 4 synchronisations manuelles atteint | Attendez le lendemain (réinitialisation à minuit UTC) |
| `EB_RATE_LIMITED` / `429` | Enable Banking limite temporairement les appels | Réessayez quelques minutes plus tard |
| `EB_NETWORK` | Le serveur ne joint pas `api.enablebanking.com` | Vérifiez l'accès sortant HTTPS (port 443) |
| `EB_BANK_ERROR` | La banque a renvoyé une erreur | Réessayez plus tard ; contactez la banque si cela persiste |
| `EB_BANK_ERROR` + `WRONG_TRANSACTIONS_PERIOD` | La banque refuse la période de transactions demandée (souvent plus de 30 jours) | AirGap réessaie une fois sur les 30 derniers jours ; l'historique plus ancien n'est pas importé |
| `EB_BANK_ERROR` + `WRONG_REQUEST_PARAMETERS` / `422` (Crédit Mutuel) | Période trop longue ou paramètres de pagination refusés par la banque | AirGap réessaie sur 30 jours ; choisissez 30 jours si le message persiste |
| `EB_BANK_ERROR` + `ASPSP_ERROR` (Crédit Mutuel, 90/180 jours) | La banque limite la profondeur d'historique | L'import bascule automatiquement sur 30 jours ; choisissez 30 jours pour éviter le repli |

### Limite Crédit Mutuel

Le Crédit Mutuel refuse les requêtes qui demandent plus de 30 jours
d'historique (`WRONG_REQUEST_PARAMETERS` / `422`, parfois `ASPSP_ERROR`) et
rejette le paramètre `transaction_status=BOOK`
(`WRONG_TRANSACTIONS_PERIOD`). AirGap :

- n'envoie plus `transaction_status` : le filtrage est fait côté serveur, les
  transactions non comptabilisées (`PDNG`) restent ignorées ;
- n'envoie que `continuation_key` pour les pages suivantes, sans les dates :
  les banques strictes refusent les deux ensemble ;
- réessaie une seule fois sur les 30 derniers jours quand la banque refuse la
  période, avec l'avertissement « Votre banque limite l'historique à
  30 jours ».

Conséquence : les transactions antérieures à 30 jours ne sont pas accessibles
avec ce connecteur. Sélectionnez l'historique **30 jours** dans le wizard pour
éviter le repli automatique.

## Diagnostic

Depuis le wizard, bouton **Aide**, puis **Copier le diagnostic**. Le résumé
contient le flag, l'état de la connexion, l'environnement, le nombre de comptes,
l'expiration du consentement, la dernière synchronisation et le code d'erreur.
Il ne contient **jamais** d'App ID, d'empreinte de clé, de certificat, de clé
privée, d'IBAN, de state ou de code PSD2.

## Vérifications serveur

```bash
# La fonctionnalité doit être active au runtime
NUXT_BANK_SYNC_ENABLED=true

# URL publique utilisée pour le callback
NUXT_PUBLIC_APP_URL=https://votre-domaine

# Accès sortant vers Enable Banking
curl -sS -o /dev/null -w '%{http_code}\n' https://api.enablebanking.com/application
```

Un `401` sur le dernier appel est normal sans JWT : il prouve que le réseau
sortant fonctionne. Un timeout indique un blocage pare-feu ou DNS.

## Synchronisation automatique

La tâche planifiée `bank:sync` tourne **toutes les heures** tant que le
processus AirGap est démarré ; le service n'autorise qu'une synchronisation par
connexion toutes les 6 h. Ce n'est pas un cron système : aucun service externe
n'est à installer.

- Rien ne se passe si `NUXT_BANK_SYNC_ENABLED` vaut `false` au runtime : la
  tâche retourne `{ skipped: true, reason: 'disabled' }`.
- Les logs affichent `[bank] synchro automatique { connections, synced, skipped,
  failed }` : uniquement des compteurs, jamais de donnée bancaire.
- Un redémarrage ne déclenche pas de rattrapage immédiat : la prochaine passe
  horaire s'en charge, et l'ouverture de l'application tente aussi une
  synchronisation.
- `BANK_SYNC_IN_PROGRESS` signifie qu'un run est déjà en cours (planificateur,
  ouverture d'app ou import manuel) : c'est normal, il suffit de patienter.
