const pendingRefreshes = new WeakMap<object, Promise<void>>()

/**
 * Enveloppe `useUserSession()` avec un rafraîchissement « single-flight ».
 *
 * Plusieurs appels simultanés (middlewares, navigation, login) partagent la
 * même requête : sans cela, une réponse tardive ou en erreur peut écraser un
 * état de session plus récent et provoquer une boucle de redirection
 * `authenticated` ↔ `guest` après connexion.
 */
export function useAuthSession() {
  const userSession = useUserSession()
  const nuxtApp = useNuxtApp()

  const refresh = (): Promise<void> => {
    const pending = pendingRefreshes.get(nuxtApp)
    if (pending) return pending

    const request = userSession.fetch().finally(() => {
      pendingRefreshes.delete(nuxtApp)
    })

    pendingRefreshes.set(nuxtApp, request)
    return request
  }

  return {
    ready: userSession.ready,
    loggedIn: userSession.loggedIn,
    user: userSession.user,
    session: userSession.session,
    refresh,
    clear: userSession.clear,
  }
}
