# Politique de confidentialité — modèle pour une instance AirGap

> La version publiée par l'application est servie sur `/confidentialite`. Les
> champs entre crochets ci-dessous sont renseignés par l'opérateur via les
> variables `NUXT_PUBLIC_LEGAL_*`, jamais codés en dur.

> **Modèle à adapter.** Ce document n'est pas un avis juridique. Remplacez les
> champs entre crochets et faites valider le texte par un professionnel avant
> publication. Chaque opérateur d'instance est responsable de sa propre
> politique.

Dernière mise à jour : [DATE]

## 1. Responsable du traitement

[NOM DE L'ÉDITEUR / ASSOCIATION / SOCIÉTÉ]
[ADRESSE]
[EMAIL DE CONTACT]

L'instance AirGap est accessible à l'adresse [URL DE L'INSTANCE].

## 2. Données traitées

AirGap stocke localement dans la base de l'instance :

- les données de compte : adresse email, nom, mot de passe haché, préférences ;
- les données financières saisies : comptes, transactions, budgets, catégories ;
- les données de connexion bancaire (optionnelle) : nom de la banque, comptes
  bancaires, soldes, transactions, identifiants de session PSD2 ;
- les secrets techniques nécessaires au fonctionnement : clé privée Enable
  Banking chiffrée, empreinte de clé, certificat public.

AirGap ne stocke jamais vos identifiants bancaires. La connexion bancaire est
en lecture seule.

## 3. Finalités et bases légales

| Finalité | Base légale |
|---|---|
| Fournir le service de gestion de finances | Exécution du contrat |
| Sécuriser les comptes (2FA, rate-limit) | Intérêt légitime |
| Synchroniser les comptes bancaires (optionnel) | Consentement |
| Répondre aux demandes de support | Intérêt légitime |

## 4. Connexion bancaire Enable Banking

La connexion bancaire est optionnelle. Elle repose sur le modèle BYO : vous
créez votre propre application Enable Banking et fournissez son App ID. AirGap
génère et chiffre la clé privée, puis interroge l'API Enable Banking pour lire
vos comptes et transactions.

Enable Banking agit comme agrégateur PSD2 et dispose de sa propre politique de
confidentialité : [LIEN ENABLE BANKING]. Les données bancaires transitent par
ses services ; elles ne sont pas revendues par l'opérateur d'AirGap.

Vous pouvez déconnecter la banque à tout moment. Les transactions déjà
importées sont conservées par défaut, avec une option de suppression.

## 5. Destinataires et sous-traitants

- Hébergeur : [HÉBERGEUR, PAYS]
- Enable Banking (si la connexion est activée) : [PAYS / GARANTIES]
- Service IA optionnel (si activé) : [NOM / PAYS], uniquement pour les libellés
  de transactions, jamais pour les données bancaires brutes.

Aucune donnée n'est vendue.

## 6. Durées de conservation

- Compte : jusqu'à sa suppression.
- Transactions et budgets : jusqu'à leur suppression ou celle du compte.
- Données bancaires : jusqu'à la déconnexion ou la suppression du compte.
- Journaux techniques : [DURÉE], sans contenu bancaire.

## 7. Sécurité

- Chiffrement AES-256-GCM des secrets avec `ENCRYPTION_KEY` ;
- mots de passe hachés (bcrypt) ;
- isolation des données par utilisateur ;
- 2FA TOTP optionnelle ;
- limitation des tentatives sur les routes sensibles.

La clé `ENCRYPTION_KEY` doit être sauvegardée séparément et rester stable tant
que des données chiffrées existent.

## 8. Vos droits

Vous disposez des droits d'accès, de rectification, d'effacement, de
limitation, d'opposition et de portabilité. AirGap fournit un export JSON et une
suppression de compte depuis l'interface ; pour toute demande :
[EMAIL DE CONTACT].

Vous pouvez introduire une réclamation auprès de l'autorité de contrôle
compétente ([CNIL](https://www.cnil.fr) en France).

## 9. Cookies

AirGap utilise uniquement un cookie de session nécessaire à l'authentification.
Aucun cookie publicitaire ou de suivi n'est déposé par défaut.

## 10. Modifications

Cette politique peut être mise à jour. La date de dernière mise à jour est
indiquée en haut du document.
