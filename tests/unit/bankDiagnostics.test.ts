import { describe, expect, it } from 'vitest'
import { buildBankDiagnostic } from '../../app/lib/bankDiagnostics'

const now = new Date('2026-12-09T12:00:00Z')

const baseInput = {
    enabled: true,
    configured: true,
    connectionStatus: 'active',
    environment: 'SANDBOX',
    bankName: 'Banque de test',
    accountsCount: 3,
    consentStatus: 'valid',
    consentValidUntil: '2027-03-01T00:00:00Z',
    lastSyncAt: '2026-12-09T10:00:00Z',
    errorCode: null,
    now
}

describe('diagnostic de connexion bancaire', () => {
    it('résume l’état de la connexion', () => {
        const diagnostic = buildBankDiagnostic(baseInput)

        expect(diagnostic).toContain('AirGap — diagnostic connexion bancaire')
        expect(diagnostic).toContain('Fonctionnalité activée : oui')
        expect(diagnostic).toContain('Configuration enregistrée : oui')
        expect(diagnostic).toContain('Statut de la connexion : active')
        expect(diagnostic).toContain('Environnement : SANDBOX')
        expect(diagnostic).toContain('Banque : Banque de test')
        expect(diagnostic).toContain('Comptes suivis : 3')
        expect(diagnostic).toContain("Code d'erreur : —")
        expect(diagnostic).toContain('9 décembre 2026')
    })

    it('affiche les valeurs absentes sans planter', () => {
        const diagnostic = buildBankDiagnostic({
            ...baseInput,
            enabled: false,
            configured: false,
            connectionStatus: null,
            environment: null,
            bankName: null,
            accountsCount: 0,
            consentStatus: null,
            consentValidUntil: null,
            lastSyncAt: null,
            errorCode: null
        })

        expect(diagnostic).toContain('Fonctionnalité activée : non')
        expect(diagnostic).toContain('Configuration enregistrée : non')
        expect(diagnostic).toContain('Statut de la connexion : —')
        expect(diagnostic).toContain('Dernière synchronisation : jamais')
        expect(diagnostic).toContain('Expiration du consentement : —')
    })

    it('n’expose jamais de secret même si l’objet source en contient', () => {
        const withSecrets = {
            ...baseInput,
            appId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
            keyFingerprint: 'f'.repeat(64),
            certificatePem: '-----BEGIN CERTIFICATE-----',
            privateKeyPem: '-----BEGIN PRIVATE KEY-----',
            iban: 'FR7630006000011234567890189',
            state: 'state-secret',
            code: 'code-psd2'
        }

        const diagnostic = buildBankDiagnostic(withSecrets)

        for (const secret of [
            withSecrets.appId,
            withSecrets.keyFingerprint,
            'BEGIN CERTIFICATE',
            'BEGIN PRIVATE KEY',
            withSecrets.iban,
            withSecrets.state,
            withSecrets.code
        ]) {
            expect(diagnostic).not.toContain(secret)
        }
    })
})
