export default defineNuxtRouteMiddleware(async () => {
    const { loggedIn, session, refresh } = useAuthSession()

    if (!loggedIn.value) await refresh()

    if (!loggedIn.value) {
        return navigateTo('/login', { replace: true })
    }

    if (session.value?.secure?.twoFactorPending) {
        return navigateTo('/auth/2fa', { replace: true })
    }
})
