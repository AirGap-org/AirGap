import { describe, expect, it } from 'vitest'
import { isOAuthProviderConfigured } from '#server/utils/oauth'

describe('OAuth provider configuration', () => {
    it('accepte un couple identifiant/secret renseigné', () => {
        expect(isOAuthProviderConfigured('client-id.apps.googleusercontent.com', 'secret')).toBe(true)
    })

    it('refuse les valeurs absentes ou vides', () => {
        expect(isOAuthProviderConfigured()).toBe(false)
        expect(isOAuthProviderConfigured('client-id', undefined)).toBe(false)
        expect(isOAuthProviderConfigured(undefined, 'secret')).toBe(false)
        expect(isOAuthProviderConfigured('', '')).toBe(false)
        expect(isOAuthProviderConfigured('   ', 'secret')).toBe(false)
    })

    it('refuse les valeurs d’exemple de .env.example', () => {
        expect(isOAuthProviderConfigured('xxx.apps.googleusercontent.com', 'xxx')).toBe(false)
        expect(isOAuthProviderConfigured('XXX-client', 'XXX-secret')).toBe(false)
    })

    it('ignore les espaces autour des valeurs', () => {
        expect(isOAuthProviderConfigured('  client-id  ', '  secret  ')).toBe(true)
    })
})
