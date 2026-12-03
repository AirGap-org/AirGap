import { useRuntimeConfig } from '#imports'
import { isOAuthProviderConfigured } from '#server/utils/oauth'

export default defineEventHandler(() => {
    const config = useRuntimeConfig()

    return {
        google: isOAuthProviderConfigured(config.oauth?.google?.clientId, config.oauth?.google?.clientSecret),
        github: isOAuthProviderConfigured(config.oauth?.github?.clientId, config.oauth?.github?.clientSecret)
    }
})
