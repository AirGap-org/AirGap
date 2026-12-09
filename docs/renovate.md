# Mises à jour de dépendances (Renovate)

Les dépendances sont mises à jour par un bot Renovate hébergé sur le groupe
GitLab `airgap-app`, dans le projet CI dédié `airgap-app/renovate-runner`.

## Fonctionnement

- Une passe automatique par jour ouvre des branches et des merge requests
  (`chore(deps): …`) sur ce dépôt et sur `AirGap-AI`.
- Les règles sont dans `renovate.json` à la racine du dépôt.
- Chaque MR passe par la pipeline habituelle (`quality`, `test`). Rien n'est
  mergé automatiquement : la protection de `master` réserve le merge aux
  Maintainers.
- Le tableau de bord des dépendances est une issue GitLab intitulée
  « Dependency Dashboard ».

## Bot et permissions

- Le bot est un service account de groupe (`renovate-airgap`) avec le rôle
  **Developer** : il peut créer des branches et des MR, jamais merger.
- Ne pas lui donner le rôle Maintainer : ce serait contourner la revue.
- Les jetons et la planification vivent dans `airgap-app/renovate-runner`, pas
  dans ce dépôt.

## Cas courants

Relancer une analyse sans attendre la passe quotidienne : depuis
`airgap-app/renovate-runner`, lancer un pipeline planifié (bouton *Play* de la
planification).

Forcer la mise à jour du lockfile : cocher la case correspondante dans l'issue
« Dependency Dashboard ».

Ignorer une version : ajouter une `packageRules` dans `renovate.json`
(`"matchPackageNames": ["…"], "allowedVersions": "…"`).

## Limites connues

Les versions épinglées en ligne de commande dans le `Dockerfile`
(`npm i -g drizzle-kit@… pg@…`) ne sont pas suivies par Renovate. Les mettre à
jour manuellement en même temps que `package.json`.
