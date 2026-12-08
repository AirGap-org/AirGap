import { z } from 'zod'
import { setResponseHeader } from 'h3'
import { requireAuth } from '#server/utils/auth'
import { checkRateLimit, consumeRateLimitAttempt } from '#server/utils/rateLimit'

const predictSchema = z.object({
    libelle: z.string().trim().min(1, 'Libellé requis').max(200, 'Libellé trop long'),
    montant: z.number().finite('Montant invalide')
})

const AI_TIMEOUT_MS = 5_000
const AI_MAX_RESPONSE_BYTES = 20_000

const getAiPredictUrl = () => {
    const config = useRuntimeConfig()
    return config.ai?.predictUrl || process.env.AIRGAP_AI_PREDICT_URL || ''
}

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)
    const body = await readValidatedBody(event, (payload) => predictSchema.safeParse(payload))

    if (!body.success) {
        throw createError({
            statusCode: 400,
            message: body.error.issues[0]?.message || 'Données invalides'
        })
    }

    const config = useRuntimeConfig()

    if (config.ai?.enabled === false) {
        throw createError({
            statusCode: 503,
            message: 'Le service de prédiction IA est désactivé.'
        })
    }

    const aiPredictUrl = getAiPredictUrl()
    if (!aiPredictUrl) {
        throw createError({
            statusCode: 503,
            message: 'Le service de prédiction IA n’est pas configuré.'
        })
    }

    const maxAttempts = Number(config.ai?.predictMaxAttempts) || 60
    const lockoutMinutes = Number(config.ai?.predictLockoutMinutes) || 15

    const rl = await checkRateLimit('ai-predict', user.id)
    if (!rl.allowed) {
        setResponseHeader(event, 'Retry-After', rl.retryAfterSec)
        throw createError({
            statusCode: 429,
            message: `Trop de prédictions. Réessayez dans ${rl.retryAfterSec}s.`
        })
    }

    const attempt = await consumeRateLimitAttempt('ai-predict', user.id, maxAttempts, lockoutMinutes)
    if (!attempt.allowed) {
        setResponseHeader(event, 'Retry-After', attempt.retryAfterSec)
        throw createError({
            statusCode: 429,
            message: `Trop de prédictions. Réessayez dans ${attempt.retryAfterSec}s.`
        })
    }

    try {
        const response = await fetch(aiPredictUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify(body.data),
            signal: AbortSignal.timeout(AI_TIMEOUT_MS)
        })

        const text = await response.text()

        if (text.length > AI_MAX_RESPONSE_BYTES) {
            throw new Error('Réponse du service IA trop volumineuse')
        }

        if (!response.ok) {
            throw new Error(`AI service error (${response.status})`)
        }

        try {
            return text ? JSON.parse(text) : {}
        } catch {
            return { raw: text }
        }
    } catch (error) {
        console.error('Erreur lors de la prédiction IA:', error)
        throw createError({
            statusCode: 502,
            message: 'Erreur lors de la prédiction.'
        })
    }
})
