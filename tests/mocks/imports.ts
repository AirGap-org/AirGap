export const useRuntimeConfig = () => ({
    databaseUrl: process.env.NUXT_DATABASE_URL || '',
    appSecret: process.env.NUXT_APP_SECRET || '',
    trustProxyHeaders: false,
    bankSync: {
        enabled: process.env.NUXT_BANK_SYNC_ENABLED === 'true',
        apiBaseUrl: process.env.NUXT_BANK_SYNC_API_BASE_URL || ''
    },
    public: {
        appUrl: process.env.NUXT_PUBLIC_APP_URL || 'http://localhost:3000',
        bankSync: {
            enabled: process.env.NUXT_BANK_SYNC_ENABLED === 'true'
        }
    },
    rateLimit: {
        maxAttempts: 5,
        lockoutMinutes: 15
    },
    ai: {
        enabled: true,
        predictUrl: 'http://127.0.0.1:1',
        predictMaxAttempts: 120,
        lockoutMinutes: 15
    }
})
