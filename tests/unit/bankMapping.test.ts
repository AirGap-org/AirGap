import { describe, expect, it } from 'vitest'
import {
    buildBankImportPayload,
    filterBankAspsps,
    getBankImportStatusLabel,
    getBankWarningMessage,
    getDefaultBankMappingSelection,
    getSelectedBankAccounts,
    isBankImportReady,
    isBankImportRollbackAvailable,
    mergeBankMappingSelection,
    shouldAutoStartBankImport,
    type BankMappingAccount
} from '../../app/lib/bankMapping'
import type { BankAspsp } from '../../shared/bank'

const accounts: BankMappingAccount[] = [
    {
        id: 'bank-a',
        name: 'Compte A',
        ibanMask: '•••• 0001',
        currency: 'EUR',
        status: 'pending',
        lastBalance: 1500,
        syncFromDate: null,
        linkedAccount: null
    },
    {
        id: 'bank-b',
        name: 'Compte B',
        ibanMask: '•••• 0002',
        currency: 'EUR',
        status: 'linked',
        lastBalance: 200,
        syncFromDate: null,
        linkedAccount: { id: 'airgap-b', accountName: 'Livret' }
    }
]

const aspsps: BankAspsp[] = [
    { name: 'BNP Paribas', country: 'FR', beta: false, psuTypes: ['personal'], maximumConsentValidityDays: 180, bic: null },
    { name: 'Crédit Agricole', country: 'FR', beta: false, psuTypes: ['personal'], maximumConsentValidityDays: 180, bic: null },
    { name: 'Genome', country: 'FR', beta: true, psuTypes: ['personal'], maximumConsentValidityDays: 180, bic: null }
]

describe('sélection du mapping bancaire', () => {
    it('sélectionne tout par défaut et conserve un rattachement existant', () => {
        const selection = getDefaultBankMappingSelection(accounts)

        expect(selection['bank-a']).toEqual({ selected: true, target: 'new' })
        expect(selection['bank-b']).toEqual({ selected: true, target: 'airgap-b' })
    })

    it('fusionne les nouveaux comptes sans écraser les choix', () => {
        const current = { 'bank-a': { selected: false, target: 'airgap-a' } }
        const merged = mergeBankMappingSelection(current, accounts)

        expect(merged['bank-a']).toEqual({ selected: false, target: 'airgap-a' })
        expect(merged['bank-b']).toEqual({ selected: true, target: 'airgap-b' })
    })

    it('compte les comptes sélectionnés', () => {
        const selection = getDefaultBankMappingSelection(accounts)
        selection['bank-a']!.selected = false

        expect(getSelectedBankAccounts(accounts, selection).map((account) => account.id)).toEqual(['bank-b'])
        expect(isBankImportReady(accounts, selection)).toBe(true)

        selection['bank-b']!.selected = false
        expect(isBankImportReady(accounts, selection)).toBe(false)
    })

    it('construit le payload attendu par l’API de synchronisation', () => {
        const selection = getDefaultBankMappingSelection(accounts)
        selection['bank-a']!.selected = false

        expect(buildBankImportPayload(accounts, selection, 30)).toEqual({
            bankAccountIds: ['bank-b'],
            mapping: [{ bankAccountId: 'bank-b', airgapAccountId: 'airgap-b' }],
            historyDays: 30
        })
    })

    it('envoie null pour un nouveau compte AirGap', () => {
        const selection = getDefaultBankMappingSelection(accounts)

        expect(buildBankImportPayload(accounts, selection).mapping).toEqual([
            { bankAccountId: 'bank-a', airgapAccountId: null },
            { bankAccountId: 'bank-b', airgapAccountId: 'airgap-b' }
        ])
    })

    it('démarre l’import automatique une seule fois, avec au moins un compte', () => {
        const selection = getDefaultBankMappingSelection(accounts)

        expect(shouldAutoStartBankImport(accounts, selection, false)).toBe(true)
        expect(shouldAutoStartBankImport(accounts, selection, true)).toBe(false)
        expect(shouldAutoStartBankImport([], {}, false)).toBe(false)

        const noneSelected = { 'bank-a': { selected: false, target: 'new' } }
        expect(shouldAutoStartBankImport([accounts[0]!], noneSelected, false)).toBe(false)
    })
})

describe('recherche et messages bancaires', () => {
    it('filtre sans tenir compte des accents ni de la casse', () => {
        expect(filterBankAspsps(aspsps, 'credit')).toHaveLength(1)
        expect(filterBankAspsps(aspsps, 'CRÉDIT')).toHaveLength(1)
        expect(filterBankAspsps(aspsps, 'genome')).toHaveLength(1)
        expect(filterBankAspsps(aspsps, '  ')).toHaveLength(3)
    })

    it('propose un libellé de statut et des avertissements lisibles', () => {
        expect(getBankImportStatusLabel('success')).toBe('Import terminé')
        expect(getBankImportStatusLabel('partial')).toBe('Import partiel')
        expect(getBankImportStatusLabel('failed')).toBe('Import échoué')
        expect(getBankImportStatusLabel('skipped')).toBe('Import ignoré')
        expect(getBankWarningMessage('BANK_SYNC_UNSUPPORTED_CURRENCY')).toContain('euro')
        expect(getBankWarningMessage('BANK_SYNC_HISTORY_REDUCED')).toContain('30 jours')
        expect(getBankWarningMessage('UNKNOWN')).toContain('avertissement')
    })

    it('n’autorise l’annulation que pour un run terminé avec des transactions', () => {
        expect(isBankImportRollbackAvailable({ runId: 'run', status: 'success', transactionsImported: 2 })).toBe(true)
        expect(isBankImportRollbackAvailable({ runId: 'run', status: 'partial', transactionsImported: 1 })).toBe(true)
        expect(isBankImportRollbackAvailable({ runId: null, status: 'success', transactionsImported: 2 })).toBe(false)
        expect(isBankImportRollbackAvailable({ runId: 'run', status: 'success', transactionsImported: 0 })).toBe(false)
        expect(isBankImportRollbackAvailable(null)).toBe(false)
    })
})
