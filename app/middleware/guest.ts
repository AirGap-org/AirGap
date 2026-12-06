export default defineNuxtRouteMiddleware(async () => {
  const { loggedIn, session, refresh } = useAuthSession()

  // Revalide toujours la session pour éviter de conserver un état client obsolète
  // après une suppression de compte ou une déconnexion.
  await refresh()

  if (!loggedIn.value) return

  if (session.value?.secure?.twoFactorPending) {
    return navigateTo('/auth/2fa', { replace: true })
  }

  return navigateTo('/', { replace: true })
})
