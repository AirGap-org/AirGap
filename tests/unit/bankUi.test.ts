import { describe, expect, it } from 'vitest'
import {
    formatBankConsent,
    formatBankDate,
    formatBankLastSync,
    getBankConnectionBadge,
    getBankDaysUntil,
    getBankDisplayName,
    getBankExpirationNotice
} from '../../app/lib/bankUi'

const DAY_MS = 24 * 60 * 60 * 1000

describe('badge d’état de la connexion', () => {
    it('associe chaque état à un libellé et une tonalité', () => {
        expect(getBankConnectionBadge('active')).toEqual({ label: 'Connectée', tone: 'positive' })
        expect(getBankConnectionBadge('pending')).toEqual({ label: 'À terminer', tone: 'warning' })
        expect(getBankConnectionBadge('expired')).toEqual({ label: 'Expirée', tone: 'negative' })
        expect(getBankConnectionBadge('error')).toEqual({ label: 'Erreur', tone: 'negative' })
        expect(getBankConnectionBadge('revoked')).toEqual({ label: 'Déconnectée', tone: 'neutral' })
    })

    it('retombe sur un état neutre quand le statut est inconnu', () => {
        expect(getBankConnectionBadge(null)).toEqual({ label: 'Inconnue', tone: 'neutral' })
        expect(getBankConnectionBadge('bizarre')).toEqual({ label: 'Inconnue', tone: 'neutral' })
    })
})

describe('formatBankLastSync', () => {
    const now = new Date(2027, 2, 15, 12, 0, 0)

    it('signale l’absence de synchronisation', () => {
        expect(formatBankLastSync(null, now)).toBe('Jamais synchronisé')
    })

    it('affiche un temps relatif pour les dernières heures', () => {
        expect(formatBankLastSync(new Date(now.getTime() - 30 * 1000), now)).toBe('À l’instant')
        expect(formatBankLastSync(new Date(now.getTime() - 5 * 60 * 1000), now)).toBe('Il y a 5 min')
        expect(formatBankLastSync(new Date(now.getTime() - 3 * 60 * 60 * 1000), now)).toBe('Il y a 3 h')
        expect(formatBankLastSync(new Date(now.getTime() - 2 * DAY_MS), now)).toBe('Il y a 2 jours')
    })

    it('reprend la date absolue au-delà de 30 jours', () => {
        expect(formatBankLastSync(new Date(2027, 0, 5, 12), now)).toBe('5 janvier 2027')
    })
})

describe('formatBankConsent', () => {
    it('formate la date d’expiration', () => {
        expect(formatBankConsent(new Date(2027, 2, 15, 12))).toBe('Valable jusqu’au 15 mars 2027')
    })

    it('gère l’absence de date', () => {
        expect(formatBankConsent(null)).toBe('Aucune expiration connue')
    })
})

describe('getBankDaysUntil', () => {
    const now = new Date(2027, 2, 15, 12, 0, 0)

    it('compte les jours restants, arrondis au jour supérieur', () => {
        expect(getBankDaysUntil(new Date(now.getTime() + 3.2 * DAY_MS), now)).toBe(4)
    })

    it('renvoie 0 pour une date passée ou le jour même', () => {
        expect(getBankDaysUntil(new Date(now.getTime() - 1), now)).toBe(0)
        expect(getBankDaysUntil(null, now)).toBeNull()
    })
})

describe('getBankExpirationNotice', () => {
    const now = new Date(2027, 2, 15, 12, 0, 0)

    it('ne renvoie rien quand le consentement est valide', () => {
        expect(getBankExpirationNotice('ok', new Date(now.getTime() + 30 * DAY_MS), now)).toBeNull()
        expect(getBankExpirationNotice(null, null, now)).toBeNull()
    })

    it('avertit quand l’expiration approche', () => {
        const notice = getBankExpirationNotice('soon', new Date(now.getTime() + 3 * DAY_MS), now)

        expect(notice).toMatchObject({ tone: 'warning', actionLabel: 'Reconnecter' })
        expect(notice?.title).toContain('3 jours')
    })

    it('gère le dernier jour avant expiration', () => {
        const notice = getBankExpirationNotice('soon', new Date(now.getTime() + 2 * 60 * 60 * 1000), now)

        expect(notice?.title).toContain('moins d’un jour')
    })

    it('signale un consentement expiré', () => {
        const notice = getBankExpirationNotice('expired', new Date(now.getTime() - DAY_MS), now)

        expect(notice).toMatchObject({ tone: 'negative', title: 'Consentement expiré' })
    })

    it('déduit l’état depuis la date quand il n’est pas fourni', () => {
        expect(getBankExpirationNotice(null, new Date(now.getTime() - DAY_MS), now)?.tone).toBe('negative')
    })
})

describe('getBankDisplayName', () => {
    it('privilégie le nom de la banque puis le nom de l’application', () => {
        expect(getBankDisplayName('BNP Paribas', 'Mon app')).toBe('BNP Paribas')
        expect(getBankDisplayName(null, 'Mon app')).toBe('Mon app')
        expect(getBankDisplayName('  ', null)).toBe('Banque connectée')
    })
})

describe('formatBankDate', () => {
    it('renvoie une chaîne vide pour une date invalide', () => {
        expect(formatBankDate(null)).toBe('')
        expect(formatBankDate('pas-une-date')).toBe('')
    })
})
