---
name: AirGap redesign
description: Refonte UI/UX AirGap — système minimaliste orienté données (typo, couleur, espacement, navigation, composants) et plan de migration.
---

# AirGap — refonte design

## Quand l'utiliser

- Refonte d'une page ou du shell de navigation.
- Décision de design-system (tokens, composants, layout).
- Migration progressive des écrans vers le nouveau système.

## 1. Direction

« Finance calme » : l'interface s'efface devant les données.

- Neutres dominants (pierre chaude), une seule couleur d'accent.
- Bordures plutôt qu'ombres.
- Chiffres tabulaires, alignements stricts.
- Densité élevée mais respiration généreuse.
- Aucune décoration sans fonction.

## 2. Typographie

- UI : Inter. Chiffres : `tabular-nums`.
- Échelle : 12 / 13 / 14 / 16 / 20 / 24 / 28 / 36.
- Graisses : 400 (texte), 500 (labels), 600 (titres, montants).
- Interdits : `font-black`, `tracking-tighter` sur du texte courant.
- Montants : 600, tabulaire, à droite.

## 3. Couleur

Base neutre, accent unique, sémantique finance séparée.

- Tokens sémantiques : `--color-background`, `--color-card`, `--color-border`,
  `--color-muted`, `--color-muted-foreground`, `--color-primary`,
  `--color-destructive`, `--color-positive`, `--color-negative`.
- Accent personnalisable via `html[data-accent]` (`AccentPicker.vue`).
- Jamais plus d'une couleur d'accent visible par écran.
- Le vert « positif » et l'accent restent distinguables.

## 4. Espacement et grille

- Base 4 px, rythme 8 px.
- Contenu : `max-w-6xl`, gouttière 24 px desktop / 16 px mobile.
- Grille 12 colonnes ; KPI en 3 ou 4 colonnes.
- Padding carte : 20 px desktop / 16 px mobile.
- Écart vertical entre sections : 24 à 32 px.

## 5. Navigation

- Desktop : sidebar fixe 240 px (logo, nav, utilisateur, accent, déconnexion).
- Mobile : topbar + bottom nav 5 entrées.
- Header de page : titre 24-28 px, sous-titre 14 px muted, action primaire à droite.
- Sélecteur de compte global persisté dans l'URL.
- Breakpoint sidebar : `md` pour rester visible sur petits laptops.

## 6. Composants

| Composant | Spec |
|---|---|
| Button primary | accent, blanc, h-36, radius 8, 500 |
| Button secondary | surface, bordure, texte, h-36 |
| Button ghost | transparent, hover surface-2 |
| Button destructive | rouge, confirmation obligatoire |
| Input / Select | h-36, bordure, focus ring accent 2 px |
| Card | surface, bordure 1 px, radius 12, **pas d'ombre** |
| Stat | label 13 muted, valeur 24/600 tabulaire, delta 13 |
| Table | en-tête 12 uppercase muted, lignes 48, hover surface-2 |
| Badge | pill, 12, soft accent |
| Modal | radius 16, overlay, ombre réservée, max 560 |
| Toast | bas-centre, 4 s, action optionnelle |
| Empty | icône 32 muted, titre 16, texte 14, action |
| Skeleton | surface-2, pulse 1.5 s |

## 7. Mouvement

- 150–200 ms, `ease-out`.
- Transitions limitées à couleur, opacité, transform.
- `prefers-reduced-motion` coupe les animations non essentielles.

## 8. UX

- Ajout de transaction en 2 clics.
- Édition inline dans les tableaux quand c'est sûr.
- Feedback optimiste + rollback en cas d'erreur.
- Erreurs inline, jamais de modale d'erreur bloquante.
- Confirmation uniquement pour les actions irréversibles.
- Dernières transactions visibles sur le tableau de bord.

## 9. États

- Loading : skeleton reproduisant la mise en page finale.
- Empty : action directe, pas de texte seul.
- Error : message + retry + support.
- Focus visible systématique, cible ≥ 44 px sur mobile.

## 10. Accessibilité

- Contraste AA, focus ring accent 2 px + offset.
- `aria-label` sur les icônes, `aria-current` sur la nav.
- Focus trap et restitution du focus après modal.
- `prefers-reduced-motion`.

## 11. Plan de migration

1. Tokens : `app/assets/css/styles.css`.
2. Shell : `AppShell.vue` (sidebar + topbar + bottom nav).
3. Header de page réutilisable (titre, sous-titre, action).
4. Pages dans l'ordre : Tableau de bord → Transactions → Budgets → Comptes → Paramètres.
5. Modals → composant commun.
6. Tableaux → composant commun + cartes mobile.
7. Supprimer les alias et classes obsolètes.

## Critères de sortie

- Aucune ombre hors overlay, aucune couleur hardcodée.
- Un seul accent par écran, accent personnalisable.
- Navigation identique et cohérente desktop/mobile.
- Skeleton / empty / error sur chaque écran de données.
- Accessibilité AA et clavier validés.
- `airgap-checks` passe.
