---
name: AirGap redesign v3
description: Refonte UI/UX AirGap v3 — shell sidebar, Inter Variable auto-hébergée, transactions en vue scindée, palette de commandes, densité et tokens sobres.
---

# AirGap — refonte v3

## Quand l'utiliser

- Modifier le shell, la navigation ou le design system v3.
- Ajouter ou refondre un écran.
- Vérifier la cohérence UX/UI avant MR.

## 1. Direction

« Finance calme » : l'interface s'efface devant les données.

- Neutres pierre chaude, une seule couleur d'accent.
- Bordures plutôt qu'ombres ; ombre réservée aux overlays.
- Chiffres tabulaires, alignements stricts.
- Densité élevée mais respiration généreuse.

## 2. Typographie

- `InterVariable` auto-hébergée : `public/fonts/InterVariable.woff2`.
- `@font-face` dans `app/assets/css/styles.css` (poids 100–900, `font-display: swap`).
- Échelle 12 / 13 / 14 / 16 / 20 / 24 / 28 / 36.
- Graisses 400 / 500 / 600 uniquement. Interdits : `font-black`, `tracking-tighter` sur du texte courant.
- Montants : `tabular-nums`, 600.

## 3. Tokens

- Source unique : `app/assets/css/styles.css`.
- Sémantiques : `--color-background`, `--color-card`, `--color-border`, `--color-muted`, `--color-muted-foreground`, `--color-primary`, `--color-destructive`, `--color-positive`, `--color-negative`, `--color-warning`.
- Palettes à **deux couleurs** via `html[data-palette]` et `ThemePicker.vue` :
  - `classic` (défaut) : vert sauge / brique ;
  - `ocean` : bleu acier / terracotta doux ;
  - `aurora` : violet grisé / rose poudré ;
  - `prune` : prune / ambre doux ;
  - `slate` : bleu-gris / vieux rose.
- La couleur A pilote l'accent et les revenus ; la couleur B pilote les dépenses et les graphiques.
- En thème clair, les couleurs sont légèrement plus saturées ; le dark utilise des variantes plus lumineuses.
- Persistance : `localStorage.palette` (ne pas confondre avec `theme` pour clair/sombre).
- Densité via `html[data-density="compact"]` (`--row-py`, `--section-gap`).
- Aucune couleur hardcodée hors tokens.

## 4. Shell

- `AppShell.vue` : sidebar rétractable (256 px / 76 px), top bar (recherche + Ajouter), bottom nav mobile.
- Sidebar : compte actif, sections Vue d'ensemble / Mouvements / Planification / Compte, thème, accent, déconnexion.
- Breakpoints : sidebar `md`, split transactions `md`.
- `CommandPalette.vue` : `⌘/Ctrl + K`, `n` quick add, `/` recherche.
- Le quick add global utilise `TransactionModal.vue` et incrémente `useState('data-version')`.

## 5. Composants

- `PageHeader.vue`, `EmptyState.vue`, `AppModal.vue` (focus trap + restitution du focus).
- `ToastViewport.vue` + `useToast()` : notifications globales, `aria-live`, action « Annuler ».
- `ConfirmDialog.vue` + `useConfirm()` : confirmations destructives avec promesse.
- `TransactionDetail.vue` : panneau d'édition (vue scindée à partir de 1120 px, sheet mobile).
- `TransactionModal`, `AccountModal`, `BudgetModal`, `CategorieModal` : formulaires v3.
- `CsvImportModal`, `TwoFactorSettings`, `TwoFactorVerify` : restylés.
- `budgets/BudgetCard.vue` : progression + rythme (dans les temps / en avance / dépassé).
- `charts/CashflowSankey.vue` : Sankey revenus → budget → dépenses, version simplifiée mobile.
- `charts/CategoryBreakdown.vue` : barres horizontales par catégorie.
- `charts/BalanceTrend.vue` : courbe de solde minimaliste.
- `AnalyticsSection.vue` : agrégation, bascule 6 mois / année, layout.
- Primitives `app/components/ui` conservées mais re-tokenisées ; `Card` sans ombre.

## 6. Écrans

- **Vue d'ensemble** : hero patrimoine + comptes, revenus/dépenses, dernières transactions, budgets en cours, analyse.
- **Transactions** : recherche, filtres type, compte, vue scindée, groupement par date, sélection multiple, import CSV, catégorisation IA.
- **Comptes** : patrimoine, cartes actives, archivés repliés.
- **Budgets** : résumé, filtre mensuel/annuel, cartes.
- **Catégories** : personnalisées / système.
- **Paramètres** : apparence (thème, accent, densité, sidebar), compte, import, raccourcis.
- **Profil** : identité, email, mot de passe, 2FA, session, suppression.
- **Auth** : split-screen, OAuth sans requête externe (pas de favicon distant).
- **À propos** : éditorial.

## 7. États et UX

- Skeletons, empty states avec action, erreurs inline.
- Confirmations destructives.
- Focus visible, `prefers-reduced-motion`, cibles ≥ 44 px.
- URL comme état (`account`, `q`).
- Pas de spinner plein écran.

## 8. Vérifications

- `npm run lint`, `npm run typecheck`, `npm run build`.
- Vérifier desktop (sidebar + split) et mobile (bottom nav + sheet).
- Thème clair/sombre, accents, densité, palette, raccourcis.
- `airgap-checks` passe.
