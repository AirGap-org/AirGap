import { formatBankDate } from './bankUi'

/**
 * Diagnostic de connexion bancaire copiable par l'utilisateur.
 *
 * Le but est de donner au support les éléments utiles (flag, état, étape,
 * code d'erreur) sans jamais exposer de secret : App ID, empreinte de clé,
 * certificat, clé privée, IBAN, state ou code PSD2 sont volontairement exclus.
 */
export type BankDiagnosticInput = {
    enabled: boolean
    configured: boolean
    connectionStatus: string | null
    environment: string | null
    bankName: string | null
    accountsCount: number
    consentStatus: string | null
    consentValidUntil: string | null
    lastSyncAt: string | null
    errorCode: string | null
    now?: Date
}

const yesNo = (value: boolean): string => value ? 'oui' : 'non'
const orDash = (value: string | null | undefined): string => value?.trim() || '—'

export const buildBankDiagnostic = (input: BankDiagnosticInput): string => {
    const now = input.now ?? new Date()
    const lines = [
        'AirGap — diagnostic connexion bancaire',
        `Date : ${formatBankDate(now)}`,
        `Fonctionnalité activée : ${yesNo(input.enabled)}`,
        `Configuration enregistrée : ${yesNo(input.configured)}`,
        `Statut de la connexion : ${orDash(input.connectionStatus)}`,
        `Environnement : ${orDash(input.environment)}`,
        `Banque : ${orDash(input.bankName)}`,
        `Comptes suivis : ${Math.max(0, input.accountsCount)}`,
        `Consentement : ${orDash(input.consentStatus)}`,
        `Expiration du consentement : ${formatBankDate(input.consentValidUntil) || '—'}`,
        `Dernière synchronisation : ${formatBankDate(input.lastSyncAt) || 'jamais'}`,
        `Code d'erreur : ${orDash(input.errorCode)}`
    ]

    return lines.join('\n')
}
