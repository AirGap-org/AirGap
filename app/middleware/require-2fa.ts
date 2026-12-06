export default defineNuxtRouteMiddleware(async () => {
    const { loggedIn, session, refresh } = useAuthSession()

    if (!loggedIn.value) await refresh()

    if (!loggedIn.value) {
        return navigateTo('/login', { replace: true })
    }

    // Si la 2FA n'est plus en attente, la page de vérification n'a plus lieu d'être.
    if (!session.value?.secure?.twoFactorPending) {
        return navigateTo('/', { replace: true })
    }
})
