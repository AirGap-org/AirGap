---
name: AirGap design
description: Guide UI/UX AirGap — identité émeraude disciplinée, accent couleur personnalisable, composants, états et accessibilité.
---

# AirGap — design & UI/UX

## Quand l'utiliser

- Création ou modification d'une page, d'un composant ou d'un modal.
- Revues UI/UX avant MR.
- Ajout d'un état (loading, empty, error) ou d'une interaction.

## 1. Principes directeurs

- Un seul objectif visuel par écran ; une action primaire claire.
- Minimalisme fonctionnel : chaque élément sert une tâche.
- Hiérarchie stable : titre → contexte → contenu → actions.
- Densité maîtrisée : beaucoup d'information, peu de bruit visuel.
- Cohérence avant originalité : réutiliser l'existant.

## 2. Tokens et thème

Source unique : `app/assets/css/styles.css` (`@theme`).

- Ne jamais hardcoder une couleur Tailwind (`emerald-600`, `red-500`…) hors tokens.
- L'accent est une variable (`--accent-*`), pas une classe.
- Les composants `app/components/ui` consomment les tokens sémantiques
  (`--color-primary`, `--color-card`, `--color-border`, `--color-muted`,
  `--color-destructive`, `--color-ring`…). Les garder définis pour light et dark.

## 3. Accent personnalisable

- Émeraude = défaut ; l'utilisateur choisit dans `AccentPicker.vue`.
- Choix persisté (`localStorage`) et appliqué sur `<html data-accent>` avant le
  paint (script inline dans `nuxt.config.js`).
- Palettes disponibles : `emerald`, `blue`, `violet`, `amber`, `rose`.
- Le dark mode doit fournir les mêmes paliers d'accent.
- L'accent ne remplace pas la sémantique finance.

## 4. Typographie

- Police : Inter.
- Échelle : 12 / 13 / 14 / 16 / 20 / 24 / 30 px.
- Graisses : 400, 500, 600. Pas de `font-black`.
- Chiffres financiers : `tabular-nums`.

## 5. Sémantique finance

- Revenu / positif : `text-positive`.
- Dépense / négatif : `text-negative`.
- Ne pas réutiliser le vert de marque pour un montant.
- Toujours afficher le signe, pas seulement la couleur.

## 6. Espacement et layout

- Rythme 4 / 8 : `gap-4`, `gap-6`, `p-4`, `p-6`.
- Conteneur : `max-w-6xl`, marges mobiles `px-4`.
- Cartes : `rounded-xl`, `border`, padding `p-4`/`p-6`.
- Une seule ombre. `.card` a déjà bordure + `shadow-sm` : ne pas empiler
  `shadow-xl`.
- Radius : `md` contrôles, `xl` cartes, `2xl` modals.

## 7. Composants

- Réutiliser `app/components/ui` (shadcn-vue) et `.card` / `.btn`.
- `Button` : `default`, `outline`, `ghost`, `destructive`, `link` ; tailles
  `sm` / `default` / `icon`.
- Modals : un titre, une action primaire, une annulation, fermeture clavier.
- Tableaux : en-tête lisible, montants à droite, alignement tabulaire.
- États : Empty state, Skeleton, Toast, Alert.
- Ne pas dupliquer un composant existant pour un besoin cosmétique.

## 8. États obligatoires

- Loading : skeleton, pas de spinner plein écran.
- Empty : icône + texte + action.
- Error : message clair + retry.
- Hover / focus-visible / active / disabled sur tout élément interactif.
- Confirmation pour toute action destructive.

## 9. UX

- Labels visibles, erreurs inline sous le champ.
- Validation au blur et à la soumission ; pas de double soumission.
- Feedback immédiat (toast) après une action.
- Navigation clavier complète, focus trap dans les modals.
- Actions rapides fréquentes accessibles en un clic.

## 10. Responsive et PWA

- Mobile-first ; cibles tactiles ≥ 44 px.
- Bottom nav sur mobile, nav complète sur desktop.
- Tableaux larges → cartes sur petit écran.
- Respecter les safe areas et laisser `pb-24` sous la bottom nav.

## 11. Dark mode

- Parité light/dark, pas d'inversion naïve.
- Surfaces sombres cohérentes, contraste vérifié.

## 12. Accessibilité

- Contraste AA (4.5:1 texte).
- `aria-label` sur les icônes boutons.
- HTML sémantique (`button`, `nav`, `main`, `h1` unique).
- `prefers-reduced-motion` respecté.

## 13. Anti-patterns connus

- `shadow-xl` sur `.card` qui a déjà bordure + `shadow-sm`.
- Titres incohérents : `text-4xl font-black` vs `text-3xl font-bold`.
- Couleurs hardcodées (`emerald-600`, `green-600`, `red-500`).
- Composants `ui/` sans tokens sémantiques → rendu transparent.
- `$fetch` en SSR sans `useRequestFetch()` → perte du cookie de session.

## Critères de sortie

- Tokens utilisés, aucune couleur hardcodée.
- Accent personnalisable fonctionnel et persistant.
- États loading / empty / error présents.
- Accessibilité AA et navigation clavier vérifiées.
- `airgap-checks` passe.
