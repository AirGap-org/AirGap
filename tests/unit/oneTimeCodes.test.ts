import { describe, expect, it } from 'vitest'
import {
    formatRecoveryCode,
    generateRecoveryCode,
    hashOneTimeCode,
    normalizeRecoveryCode,
    RECOVERY_CODE_PATTERN,
} from '#server/utils/oneTimeCodes'

describe('oneTimeCodes', () => {
    it('génère des codes de secours au bon format', () => {
        for (let index = 0; index < 50; index++) {
            const code = generateRecoveryCode()
            expect(code).toMatch(RECOVERY_CODE_PATTERN)
            expect(formatRecoveryCode(code)).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
        }
    })

    it('normalise les codes saisis avec tirets, espaces ou minuscules', () => {
        expect(normalizeRecoveryCode(' abcd-efgh-jklm ')).toBe('ABCDEFGHJKLM')
        expect(normalizeRecoveryCode('ABCD EFGH JKLM')).toBe('ABCDEFGHJKLM')
    })

    it('hache de façon déterministe et non réversible', () => {
        const hash = hashOneTimeCode('abc')
        expect(hash).toBe(hashOneTimeCode('abc'))
        expect(hash).not.toBe(hashOneTimeCode('abd'))
        expect(hash).toHaveLength(64)
        expect(hash).not.toContain('abc')
    })
})
