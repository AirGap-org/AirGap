---
name: AirGap redesign v3
description: Refonte UI/UX AirGap v3 — shell sidebar, palettes à deux couleurs, Sankey cashflow, toasts avec annulation, formulaire rapide et transactions en vue scindée.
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
- Aucune couleur hardcodée hors tokens.

## 2. Typographie

- `InterVariable` auto-hébergée : `public/fonts/InterVariable.woff2`.
- `@font-face` dans `app/assets/css/styles.css` (poids 100–900, `font-display: swap`).
- Échelle 12 / 13 / 14 / 16 / 20 / 24 / 28 / 36.
- Graisses 400 / 500 / 600 uniquement. Interdits : `font-black`, `tracking-tighter` sur du texte courant.
- Montants : `tabular-nums`, 600.

## 3. Tokens et palettes

Source unique : `app/assets/css/styles.css`.

Sémantiques : `--color-background`, `--color-card`, `--color-border`, `--color-muted`, `--color-muted-foreground`, `--color-primary`, `--color-destructive`, `--color-positive`, `--color-negative`, `--color-warning`.

Palettes à **deux couleurs** via `html[data-palette]` et `ThemePicker.vue` :

| Palette | Revenus / accent (clair) | Dépenses (clair) |
|---|---|---|
| `classic` (défaut) | `#1f7a5a` | `#bf4f49` |
| `ocean` | `#2e6fa8` | `#bd6741` |
| `aurora` | `#6b4fa0` | `#b24d68` |
| `prune` | `#7a4f72` | `#ac763a` |
| `slate` | `#51647a` | `#a55a6a` |

- La couleur A pilote l'accent et les revenus ; la couleur B pilote les dépenses et les graphiques.
- En thème clair, les couleurs sont légèrement plus saturées ; le dark utilise des variantes plus lumineuses.
- Persistance : `localStorage.palette` (ne pas confondre avec `theme` pour clair/sombre).
- Migration des anciens accents : `emerald → classic`, `blue → ocean`, `violet/rose → aurora`, `amber/earth → prune`.
- Densité via `html[data-density="compact"]` (`--row-py`, `--section-gap`).

## 4. Shell

- `AppShell.vue` : sidebar rétractable (256 px / 76 px), top bar (recherche + sélecteur de compte mobile), bottom nav mobile.
- Sidebar : compte actif, sections Vue d'ensemble / Mouvements / Planification / Compte, thème, palette, déconnexion.
- **Pas de bouton « Ajouter » dans la topbar** : l'ajout rapide passe par `N` ou `⌘/Ctrl + K`.
- Breakpoints : sidebar `md`, vue scindée des transactions `min-[1024px]`, sheet mobile en dessous.
- `CommandPalette.vue` : `⌘/Ctrl + K`, `n` quick add, `/` recherche.
  - Recherche les transactions (description/catégorie) et ouvre le détail via `/transactions?tx=…`.
- Le quick add global utilise `TransactionModal.vue` et incrémente `useState('data-version')`.

## 5. Composants

- `PageHeader.vue`, `EmptyState.vue`.
- `AppModal.vue` : focus trap, focus initial (`data-autofocus`), restitution du focus, `Échap`, scroll lock.
  - Le comportement vient de `useDialogFocus()` (partagé avec `BottomSheet`).
- `BottomSheet.vue` : sheet mobile avec poignée, geste de fermeture, `role="dialog"`, safe area basse.
- `Amount.vue` : montant formaté (`formatCurrency` / `formatSignedCurrency` de `app/lib/format.ts`), `signed`, `tone` (`auto`, `positive`, `negative`).
- `Badge.vue` : variantes `neutral`, `positive`, `negative`, `warning`, `primary`.
- `SegmentedControl.vue` : groupes de boutons pilotés par `v-model`, `role="group"` + `aria-label`.
- `useAccounts()` / `useCategories()` : fetch partagés (`useAsyncData` + clé stable), invalidés par `data-version`.
- `ToastViewport.vue` + `useToast()` : notifications globales, `aria-live`, action « Annuler ».
- `ConfirmDialog.vue` + `useConfirm()` : confirmations destructives avec promesse, focus sur « Annuler ».
- `TransactionDetail.vue` : panneau d'édition (vue scindée à partir de 1024 px ; sur mobile, la même carte passe en sheet sans en-tête dupliqué).
- `TransactionModal.vue` : formulaire rapide (autofocus montant, dates Aujourd'hui/Hier, dernier compte/catégorie par type, `⌘/Ctrl + Entrée`, « Enregistrer et nouveau »).
- `ThemePicker.vue` : pastilles bicolores des 5 palettes.
- `AccountModal`, `BudgetModal`, `CategorieModal` : formulaires v3.
- `CsvImportModal`, `TwoFactorSettings`, `TwoFactorVerify` : restylés.
- `budgets/BudgetCard.vue` : progression + rythme (dans les temps / en avance / dépassé).
- `charts/CashflowSankey.vue` : Sankey revenus → budget → dépenses.
  - 800×500, centre fusionné (gap 0), nœuds extérieurs espacés de 6 px, **aucun gap à mi-parcours**.
  - Top 4 revenus, top 3 dépenses, « Autres », nœud « Épargne » si surplus.
  - Version mobile simplifiée : 3 catégories max, sans labels latéraux.
- `charts/CategoryBreakdown.vue` : barres horizontales par catégorie (mois courant).
- `charts/BalanceTrend.vue` : courbe de solde minimaliste.
- `AnalyticsSection.vue` : agrégation, bascule 6 mois / année, layout.
- Primitives `app/components/ui` conservées mais re-tokenisées ; `Card` sans ombre.

## 6. Écrans

- **Vue d'ensemble** : hero patrimoine + comptes, revenus/dépenses, dernières transactions, budgets en cours, Sankey + catégories + solde.
- **Transactions** : recherche, filtres type, **filtre de compte global**, vue scindée, groupement par date, sélection multiple, import CSV, catégorisation IA, `?tx` pour sélectionner un détail.
  - Sélection explicite : bouton « Sélectionner », cases visibles uniquement dans ce mode ; la barre flottante ne propose que **Supprimer** (avec annulation) et **Annuler**.
  - Détail : carte unique, à droite ≥ 1024 px ; en dessous, la même carte s'ouvre en sheet (clic extérieur ou glissement vers le bas pour fermer).
  - Liste paginée : première page de 100, bouton « Charger plus » ; l'API `GET /api/transactions?limit=&offset=` renvoie `total` et `hasMore`.
  - Recherche et filtres s'appliquent côté client ; les pages restantes sont chargées à la demande quand un filtre est actif.
  - Sur mobile, la barre de filtres est sticky sous le header ; les en-têtes de date ne le sont qu'à partir de `md`.
- **Comptes** : patrimoine, cartes actives, archivés repliés.
- **Budgets** : résumé, filtre mensuel/annuel, cartes.
- **Catégories** : personnalisées / système.
- **Paramètres** : apparence (thème, **palette**, densité, sidebar), compte, import, raccourcis.
- **Profil** : identité, email, mot de passe, 2FA, session, suppression.
- **Auth** : split-screen, OAuth sans requête externe (pas de favicon distant).
- **À propos** : éditorial.

## 7. États et UX

- Skeletons, empty states avec action, erreurs inline.
- Suppression de transaction : retrait immédiat + toast « Annuler » (5 s), suppression réelle différée.
- Confirmations destructives via `ConfirmDialog` (comptes, budgets, catégories).
- Toasts de succès/erreur sur les actions courantes.
- Focus visible, `prefers-reduced-motion`, cibles ≥ 44 px.
- URL comme état (`account`, `q`, `tx`).
- Pas de spinner plein écran.
- Safe areas : `pb-safe`, `pb-safe-0`, `bottom-safe` dans `styles.css` pour la bottom nav, le contenu et les barres flottantes.

## 8. Accessibilité

- Skip link « Aller au contenu » dans `AppShell`, cible `main#contenu`.
- `AppModal` et `BottomSheet` : `role="dialog"`, `aria-modal`, focus trap, restitution du focus, `Échap`.
- Icônes décoratives : `aria-hidden="true"` (Lucide) ; boutons icône seule : `aria-label`.
- `aria-live` sur les toasts et le compteur de résultats ; `aria-current` sur la ligne active et la navigation.
- Contrastes vérifiés (AA, texte normal) sur les 5 palettes, clair et sombre :
  - `muted-foreground` ≥ 4.59:1.
  - `negative` clair : ocean `#a8552f`, prune `#8f5f2a` (corrigés), les autres ≥ 4.5:1.
  - `warning` clair `#b45309`, sombre `#f59e0b`.
  - En sombre, `primary-600/700` pointent sur `accent-400` pour les liens et badges.
- `prefers-reduced-motion` neutralise transitions et animations.

## 9. Vérifications

- `npm run lint`, `npm run typecheck`, `npm run build`.
- Vérifier desktop (sidebar + split) et mobile (bottom nav + sheet).
- Thème clair/sombre, 5 palettes, densité, raccourcis.
- Toasts + annulation, confirmations, focus trap, formulaire rapide.
- `airgap-checks` passe.
