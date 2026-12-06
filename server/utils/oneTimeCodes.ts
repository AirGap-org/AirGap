import crypto from 'node:crypto'

/**
 * Hachage des codes de secours 2FA à usage unique.
 *
 * On utilise un HMAC clé avec NUXT_APP_SECRET plutôt qu'un simple SHA-256 :
 * une fuite de la base seule ne permet pas de retrouver les valeurs en clair
 * par force brute. La clé n'est jamais stockée en base.
 */
const getSecret = (): string => {
    const secret = process.env.NUXT_APP_SECRET || ''
    if (secret.length < 32) {
        throw new Error('NUXT_APP_SECRET est requis pour hacher les jetons à usage unique.')
    }
    return secret
}

export const hashOneTimeCode = (value: string): string => {
    return crypto.createHmac('sha256', getSecret()).update(value).digest('hex')
}

/** Alphabet sans caractères ambigus (pas de I, O, 0, 1). */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const RECOVERY_CODE_LENGTH = 12

export const normalizeRecoveryCode = (code: string): string => {
    return code.replace(/[\s-]/g, '').toUpperCase()
}

export const formatRecoveryCode = (code: string): string => {
    const normalized = normalizeRecoveryCode(code)
    return normalized.match(/.{1,4}/g)?.join('-') ?? normalized
}

export const generateRecoveryCode = (): string => {
    const bytes = crypto.randomBytes(RECOVERY_CODE_LENGTH)
    let code = ''

    for (const byte of bytes) {
        code += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]
    }

    return code
}

export const RECOVERY_CODE_PATTERN = new RegExp(`^[${RECOVERY_ALPHABET}]{${RECOVERY_CODE_LENGTH}}$`)
