// Clés déterministes : les tests ne doivent jamais dépendre du .env local.
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef'
process.env.NUXT_APP_SECRET = 'fedcba9876543210fedcba9876543210'
process.env.NUXT_DATABASE_URL ||= 'postgresql://airgap:airgap123@localhost:5432/airgap_test'
process.env.AI_ENABLED = 'false'
// Valeur par défaut pour la suite ; la CI et les tests E2E peuvent imposer
// `false` pour vérifier que toutes les routes bancaires sont bien masquées.
process.env.NUXT_BANK_SYNC_ENABLED ??= 'true'
process.env.NUXT_PUBLIC_APP_URL ||= 'http://localhost:3000'

const { createError } = await import('h3')
const { encryptText, decryptText } = await import('../server/utils/crypto')

// `useStorage` est un auto-import Nitro : en test unitaire, fournir un stockage
// mémoire équivalent (utilisé notamment par le rate-limit).
const memoryStorage = new Map<string, unknown>()
const useStorage = () => ({
    getItem: async <T = unknown>(key: string): Promise<T | null> => {
        return memoryStorage.has(key) ? (memoryStorage.get(key) as T) : null
    },
    setItem: async (key: string, value: unknown): Promise<void> => {
        memoryStorage.set(key, value)
    },
    removeItem: async (key: string): Promise<void> => {
        memoryStorage.delete(key)
    },
    hasItem: async (key: string): Promise<boolean> => memoryStorage.has(key),
    getKeys: async (): Promise<string[]> => [...memoryStorage.keys()],
    clear: async (): Promise<void> => {
        memoryStorage.clear()
    }
})

Object.assign(globalThis, {
    createError,
    encryptText,
    decryptText,
    useStorage
})
