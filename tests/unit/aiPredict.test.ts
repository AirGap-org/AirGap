import { describe, expect, it } from 'vitest'
import {
    DEFAULT_AI_PREDICT_LOCKOUT_MINUTES,
    DEFAULT_AI_PREDICT_MAX_ATTEMPTS,
    resolveAiPredictLockoutMinutes,
    resolveAiPredictMaxAttempts,
    resolveAiPredictUrl
} from '#server/utils/aiPredict'

describe('configuration de la prédiction IA', () => {
    it('supprime tout fallback public quand aucune URL n’est configurée', () => {
        expect(resolveAiPredictUrl(undefined)).toBe('')
        expect(resolveAiPredictUrl(null)).toBe('')
        expect(resolveAiPredictUrl('')).toBe('')
        expect(resolveAiPredictUrl('   ')).toBe('')
    })

    it('conserve et nettoie l’URL interne configurée', () => {
        expect(resolveAiPredictUrl(' http://airgap-ai:8000/predire ')).toBe('http://airgap-ai:8000/predire')
    })

    it('lit encore l’ancienne variable AIRGAP_AI_PREDICT_URL en dernier recours', () => {
        expect(resolveAiPredictUrl('', 'http://airgap-ai:8000/predire')).toBe('http://airgap-ai:8000/predire')
        expect(resolveAiPredictUrl('http://runtime/predire', 'http://legacy/predire')).toBe('http://runtime/predire')
    })

    it('applique les valeurs par défaut du quota', () => {
        expect(resolveAiPredictMaxAttempts(undefined)).toBe(DEFAULT_AI_PREDICT_MAX_ATTEMPTS)
        expect(resolveAiPredictMaxAttempts('')).toBe(DEFAULT_AI_PREDICT_MAX_ATTEMPTS)
        expect(resolveAiPredictMaxAttempts(0)).toBe(DEFAULT_AI_PREDICT_MAX_ATTEMPTS)
        expect(resolveAiPredictMaxAttempts(-3)).toBe(DEFAULT_AI_PREDICT_MAX_ATTEMPTS)
    })

    it('lit le quota surchargé au runtime, y compris depuis une variable d’env (chaîne)', () => {
        expect(resolveAiPredictMaxAttempts(60)).toBe(60)
        expect(resolveAiPredictMaxAttempts('60')).toBe(60)
        expect(resolveAiPredictMaxAttempts('42.9')).toBe(42)
    })

    it('applique les valeurs par défaut du verrouillage', () => {
        expect(resolveAiPredictLockoutMinutes(undefined)).toBe(DEFAULT_AI_PREDICT_LOCKOUT_MINUTES)
        expect(resolveAiPredictLockoutMinutes(0)).toBe(DEFAULT_AI_PREDICT_LOCKOUT_MINUTES)
        expect(resolveAiPredictLockoutMinutes('2')).toBe(2)
    })
})
