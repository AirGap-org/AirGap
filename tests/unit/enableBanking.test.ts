import crypto from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
    ENABLE_BANKING_ERROR_CODES,
    ENABLE_BANKING_ERROR_MESSAGES,
    EnableBankingError,
    decryptEnableBankingPrivateKey,
    encryptEnableBankingPrivateKey,
    generateEnableBankingCertificate,
    getEnableBankingKeyFingerprint,
    getEnableBankingUserMessage,
    isEnableBankingError,
    mapEnableBankingHttpError,
    normalizeEnableBankingError,
    parseEnableBankingPrivateKey,
    parseEnableBankingRetryAfter,
    signEnableBankingJwt
} from '#server/utils/enableBanking'
import { decodeProtectedHeader, jwtVerify } from 'jose'

const APP_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

const generatePrivateKeyPem = (bits: number, type: 'pkcs8' | 'pkcs1' = 'pkcs8'): string => {
    const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: bits })

    return privateKey.export({ type, format: 'pem' }).toString()
}

const rsa2048Pem = generatePrivateKeyPem(2048)
const rsa4096Pem = generatePrivateKeyPem(4096)

let certificate: Awaited<ReturnType<typeof generateEnableBankingCertificate>>

beforeAll(async () => {
    certificate = await generateEnableBankingCertificate({
        commonName: 'AirGap Test',
        now: new Date('2026-01-01T00:00:00Z')
    })
})

describe('signEnableBankingJwt', () => {
    it('produit un JWT RS256 conforme (header, kid, iss, aud, iat, exp)', async () => {
        const now = Date.UTC(2026, 0, 1, 12, 0, 0)
        const jwt = await signEnableBankingJwt({ appId: APP_ID, privateKeyPem: rsa2048Pem, now })

        expect(decodeProtectedHeader(jwt)).toMatchObject({
            alg: 'RS256',
            typ: 'JWT',
            kid: APP_ID
        })

        const { payload } = await jwtVerify(jwt, crypto.createPublicKey(rsa2048Pem), {
            issuer: 'enablebanking.com',
            audience: 'api.enablebanking.com',
            currentDate: new Date(now)
        })

        expect(payload.iat).toBe(Math.floor(now / 1000))
        expect(payload.exp).toBe(Math.floor(now / 1000) + 3600)
    })

    it('accepte et normalise une clé PKCS#1', async () => {
        const pkcs1 = generatePrivateKeyPem(2048, 'pkcs1')
        const jwt = await signEnableBankingJwt({ appId: APP_ID, privateKeyPem: pkcs1 })

        await expect(jwtVerify(jwt, crypto.createPublicKey(pkcs1))).resolves.toBeTruthy()
        expect(parseEnableBankingPrivateKey(pkcs1).privateKeyPem).toContain('-----BEGIN PRIVATE KEY-----')
    })

    it('refuse un App ID vide', async () => {
        await expect(signEnableBankingJwt({ appId: '  ', privateKeyPem: rsa2048Pem })).rejects.toThrow(
            'App ID Enable Banking manquant'
        )
    })
})

describe('parseEnableBankingPrivateKey', () => {
    it('accepte RSA 4096 et RSA 2048', () => {
        expect(parseEnableBankingPrivateKey(rsa4096Pem).modulusLength).toBe(4096)
        expect(parseEnableBankingPrivateKey(rsa2048Pem).modulusLength).toBe(2048)
    })

    it('refuse une clé RSA trop petite', () => {
        const small = generatePrivateKeyPem(1024)

        expect(() => parseEnableBankingPrivateKey(small)).toThrow(EnableBankingError)
        expect(() => parseEnableBankingPrivateKey(small)).toThrow(ENABLE_BANKING_ERROR_MESSAGES.EB_KEY_INVALID)
    })

    it('refuse un certificat public', () => {
        expect(() => parseEnableBankingPrivateKey(certificate.certificatePem)).toThrow(EnableBankingError)
    })

    it('refuse une clé publique', () => {
        const publicPem = crypto.createPublicKey(rsa2048Pem)
            .export({ type: 'spki', format: 'pem' })
            .toString()

        expect(() => parseEnableBankingPrivateKey(publicPem)).toThrow(EnableBankingError)
    })

    it('refuse une clé EC', () => {
        const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' })
        const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

        expect(() => parseEnableBankingPrivateKey(pem)).toThrow(EnableBankingError)
    })

    it('refuse un PEM chiffré', () => {
        const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
        const pem = privateKey.export({
            type: 'pkcs8',
            format: 'pem',
            cipher: 'aes-256-cbc',
            passphrase: 'secret'
        }).toString()

        expect(() => parseEnableBankingPrivateKey(pem)).toThrow(EnableBankingError)
    })

    it('refuse un PEM malformé ou vide', () => {
        expect(() => parseEnableBankingPrivateKey('')).toThrow(EnableBankingError)
        expect(() => parseEnableBankingPrivateKey('pas une clé')).toThrow(EnableBankingError)
    })
})

describe('empreinte de clé', () => {
    it('est stable entre clé privée, clé publique et normalisation', () => {
        const details = parseEnableBankingPrivateKey(rsa2048Pem)
        const publicPem = crypto.createPublicKey(rsa2048Pem)
            .export({ type: 'spki', format: 'pem' })
            .toString()

        expect(details.keyFingerprint).toMatch(/^[0-9a-f]{64}$/)
        expect(getEnableBankingKeyFingerprint(rsa2048Pem)).toBe(details.keyFingerprint)
        expect(getEnableBankingKeyFingerprint(publicPem)).toBe(details.keyFingerprint)
        expect(getEnableBankingKeyFingerprint(generatePrivateKeyPem(2048, 'pkcs1'))).toMatch(/^[0-9a-f]{64}$/)
    })

    it('correspond au SHA-256 de la SPKI DER', () => {
        const spki = crypto.createPublicKey(rsa2048Pem).export({ type: 'spki', format: 'der' })
        const expected = crypto.createHash('sha256').update(spki).digest('hex')

        expect(parseEnableBankingPrivateKey(rsa2048Pem).keyFingerprint).toBe(expected)
    })
})

describe('generateEnableBankingCertificate', () => {
    it('génère une clé RSA 4096 et un certificat X.509 valide 365 jours', () => {
        const parsed = new crypto.X509Certificate(certificate.certificatePem)
        const details = parseEnableBankingPrivateKey(certificate.privateKeyPem)

        expect(certificate.modulusLength).toBe(4096)
        expect(details.modulusLength).toBe(4096)
        expect(certificate.keyFingerprint).toBe(details.keyFingerprint)

        const notAfter = new Date(parsed.validTo).getTime()
        const notBefore = new Date(parsed.validFrom).getTime()
        expect(notAfter - notBefore).toBeGreaterThan(364 * 24 * 60 * 60_000)
        expect(notAfter - notBefore).toBeLessThanOrEqual(366 * 24 * 60 * 60_000)

        const certificatePublicKey = parsed.publicKey.export({ type: 'spki', format: 'pem' }).toString()
        expect(certificatePublicKey).toBe(details.publicKeyPem)
        expect(certificate.certificatePem).not.toContain('PRIVATE KEY')
    })
})

describe('chiffrement de la clé privée', () => {
    it('chiffre via encryptText sans exposer le PEM', () => {
        const encrypted = encryptEnableBankingPrivateKey(rsa2048Pem)

        expect(encrypted.startsWith('v2:')).toBe(true)
        expect(encrypted).not.toContain('PRIVATE KEY')
        expect(encrypted).not.toContain(rsa2048Pem.slice(40, 80))
        expect(decryptEnableBankingPrivateKey(encrypted)).toBe(rsa2048Pem)
    })

    it('refuse une clé invalide avant chiffrement', () => {
        expect(() => encryptEnableBankingPrivateKey('pas une clé')).toThrow(EnableBankingError)
    })

    it('refuse une donnée chiffrée altérée', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const encrypted = encryptEnableBankingPrivateKey(rsa2048Pem)
        const parts = encrypted.split(':')
        const cipher = parts[3] ?? ''
        parts[3] = `${cipher.slice(0, -1)}${cipher.endsWith('0') ? '1' : '0'}`

        expect(() => decryptEnableBankingPrivateKey(parts.join(':'))).toThrow(EnableBankingError)
    })
})

describe('taxonomie d\'erreurs', () => {
    it('fournit un message français pour chaque code', () => {
        for (const code of ENABLE_BANKING_ERROR_CODES) {
            expect(getEnableBankingUserMessage(code)).toBe(ENABLE_BANKING_ERROR_MESSAGES[code])
            expect(getEnableBankingUserMessage(code).length).toBeGreaterThan(10)
        }
    })

    it('mappe les statuts HTTP', () => {
        expect(mapEnableBankingHttpError(401).code).toBe('EB_KEY_INVALID')
        expect(mapEnableBankingHttpError(403).code).toBe('EB_APP_INACTIVE')
        expect(mapEnableBankingHttpError(404).code).toBe('EB_BANK_ERROR')
        expect(mapEnableBankingHttpError(429).code).toBe('EB_RATE_LIMITED')
        expect(mapEnableBankingHttpError(503).code).toBe('EB_BANK_ERROR')
        expect(mapEnableBankingHttpError(418).code).toBe('EB_BANK_ERROR')
    })

    it('priorise le code métier Enable Banking', () => {
        expect(mapEnableBankingHttpError(422, { error: 'REDIRECT_URI_NOT_ALLOWED' }).code)
            .toBe('EB_REDIRECT_MISSING')
        expect(mapEnableBankingHttpError(422, { error: 'NO_ACCOUNTS_ADDED' }).code)
            .toBe('EB_NO_ACCOUNTS')
        expect(mapEnableBankingHttpError(400, { error: 'EXPIRED_SESSION' }).code)
            .toBe('EB_CONSENT_EXPIRED')
        expect(mapEnableBankingHttpError(400, { error: 'INVALID_HOST' }).code)
            .toBe('EB_ENV_MISMATCH')
        expect(mapEnableBankingHttpError(403, { error: 'ACCESS_DENIED' }).code)
            .toBe('EB_APP_INACTIVE')
        expect(mapEnableBankingHttpError(429, { error: 'ASPSP_RATE_LIMIT_EXCEEDED' }).code)
            .toBe('EB_RATE_LIMITED')
    })

    it('détecte une erreur typée', () => {
        const error = new EnableBankingError('EB_NETWORK')

        expect(isEnableBankingError(error)).toBe(true)
        expect(isEnableBankingError(new Error('autre'))).toBe(false)
        expect(error.statusCode).toBe(504)
    })

    it('normalise une erreur réseau ou inconnue', () => {
        expect(normalizeEnableBankingError(new TypeError('fetch failed')).code).toBe('EB_NETWORK')
        expect(normalizeEnableBankingError(Object.assign(new Error('aborted'), { name: 'AbortError' })).code)
            .toBe('EB_NETWORK')
        expect(normalizeEnableBankingError(new Error('boom')).code).toBe('EB_UNKNOWN')

        const existing = new EnableBankingError('EB_RATE_LIMITED')
        expect(normalizeEnableBankingError(existing)).toBe(existing)
    })

    it('analyse Retry-After en secondes ou en date', () => {
        expect(parseEnableBankingRetryAfter('12')).toBe(12)
        expect(parseEnableBankingRetryAfter('0')).toBe(0)
        expect(parseEnableBankingRetryAfter('invalid')).toBeUndefined()
        expect(parseEnableBankingRetryAfter(null)).toBeUndefined()

        const now = Date.UTC(2026, 0, 1, 12, 0, 0)
        const date = new Date(now + 30_000).toUTCString()
        expect(parseEnableBankingRetryAfter(date, now)).toBe(30)
    })
})
