import { describe, expect, it } from 'vitest'
import {
    buildBankExternalId,
    buildBankTransactionDescription,
    calculateOpeningBalance,
    mapBankTransaction,
    parseBankBalances,
    parseBankDate,
    parseBankTransactionsPage,
    pickBookedBalance
} from '#server/utils/bankSync'

const debitTransaction = () => ({
    transaction_id: null,
    entry_reference: 'entry-debit',
    transaction_amount: { currency: 'EUR', amount: '5.21' },
    credit_debit_indicator: 'DBIT',
    status: 'BOOK',
    booking_date: '2026-12-08',
    value_date: '2026-12-07',
    transaction_date: '2026-12-06',
    creditor: { name: 'Marchand test' },
    debtor: null,
    remittance_information: ['Reference test', 'Libelle test'],
    bank_transaction_code: { description: 'Korttiosto' },
    note: null
})

const creditTransaction = () => ({
    transaction_id: 'tx-credit',
    entry_reference: 'entry-credit',
    transaction_amount: { currency: 'EUR', amount: '41.45' },
    credit_debit_indicator: 'CRDT',
    status: 'BOOK',
    booking_date: null,
    value_date: '2026-12-07',
    transaction_date: '2026-12-06',
    creditor: null,
    debtor: { name: 'Emetteur test' },
    remittance_information: ['Reference test'],
    bank_transaction_code: { description: 'Pano' },
    note: null
})

describe('mapBankTransaction', () => {
    it('convertit un débit en dépense avec un montant signé négatif', () => {
        const result = mapBankTransaction(debitTransaction())

        expect(result.ok).toBe(true)
        if (!result.ok) return

        expect(result.value.typeTransaction).toBe('depense')
        expect(result.value.signedAmount).toBe(-5.21)
        expect(result.value.amount).toBe('5.21')
        expect(result.value.currency).toBe('EUR')
        expect(result.value.date.toISOString()).toBe('2026-12-08T00:00:00.000Z')
        expect(result.value.description).toBe('Marchand test — Reference test Libelle test — Korttiosto')
    })

    it('convertit un crédit en revenu et privilégie booking_date puis value_date', () => {
        const result = mapBankTransaction(creditTransaction())

        expect(result.ok).toBe(true)
        if (!result.ok) return

        expect(result.value.typeTransaction).toBe('revenu')
        expect(result.value.signedAmount).toBe(41.45)
        expect(result.value.date.toISOString()).toBe('2026-12-07T00:00:00.000Z')
        expect(result.value.description).toBe('Emetteur test — Reference test — Pano')
        // transaction_id est prioritaire sur entry_reference.
        expect(result.value.externalId).toBe('tx-credit')
    })

    it('retombe sur entry_reference quand transaction_id est absent', () => {
        const result = mapBankTransaction(debitTransaction())

        expect(result.ok).toBe(true)
        if (!result.ok) return

        expect(result.value.externalId).toBe('entry-debit')
    })

    it('ignore les transactions non comptabilisées', () => {
        const result = mapBankTransaction({ ...debitTransaction(), status: 'PDNG' })

        expect(result).toEqual({ ok: false, reason: 'not_booked' })
    })

    it('ignore les devises hors EUR pour le MVP', () => {
        const result = mapBankTransaction({
            ...debitTransaction(),
            transaction_amount: { currency: 'USD', amount: '5.21' }
        })

        expect(result).toEqual({ ok: false, reason: 'unsupported_currency' })
    })

    it('refuse un indicateur inconnu et une date invalide', () => {
        expect(mapBankTransaction({ ...debitTransaction(), credit_debit_indicator: 'XXXX' }))
            .toEqual({ ok: false, reason: 'unsupported_indicator' })
        expect(mapBankTransaction({
            ...debitTransaction(),
            booking_date: null,
            value_date: null,
            transaction_date: '08/12/2026'
        })).toEqual({ ok: false, reason: 'invalid_date' })
    })

    it('construit un libellé de secours quand aucune contrepartie n’est fournie', () => {
        const description = buildBankTransactionDescription({
            creditor: null,
            debtor: null,
            remittance_information: [],
            bank_transaction_code: { description: 'Frais bancaires' },
            note: null
        }, 'DBIT')

        expect(description).toBe('Frais bancaires')
    })
})

describe('soldes Enable Banking', () => {
    it('privilégie le solde booked ITBD', () => {
        const balances = parseBankBalances({
            balances: [
                {
                    balance_type: 'ITAV',
                    balance_amount: { currency: 'EUR', amount: '-940.18' }
                },
                {
                    balance_type: 'ITBD',
                    balance_amount: { currency: 'EUR', amount: '-952.28' }
                },
                {
                    balance_type: 'VALU',
                    balance_amount: { currency: 'EUR', amount: '-952.28' }
                }
            ]
        })

        expect(pickBookedBalance(balances)).toMatchObject({
            type: 'ITBD',
            currency: 'EUR',
            amount: -952.28
        })
    })

    it('retombe sur ITAV puis sur une autre devise pour pouvoir la signaler', () => {
        const fallback = parseBankBalances({
            balances: [{
                balance_type: 'ITAV',
                balance_amount: { currency: 'EUR', amount: '12.50' }
            }]
        })
        expect(pickBookedBalance(fallback)).toMatchObject({ type: 'ITAV', amount: 12.5 })

        const foreign = parseBankBalances({
            balances: [{
                balance_type: 'ITBD',
                balance_amount: { currency: 'USD', amount: '20' }
            }]
        })
        expect(pickBookedBalance(foreign)).toMatchObject({ currency: 'USD', amount: 20 })
    })

    it('ignore les soldes malformés', () => {
        expect(parseBankBalances({
            balances: [
                { balance_type: 'ITBD', balance_amount: { currency: 'EURO', amount: '10' } },
                { balance_type: 'ITBD', balance_amount: { currency: 'EUR', amount: 'abc' } },
                null
            ]
        })).toEqual([])
    })
})

describe('pagination et déduplication', () => {
    it('extrait la page et la clé de continuation', () => {
        expect(parseBankTransactionsPage({
            transactions: [{ id: 1 }],
            continuation_key: 'next'
        })).toEqual({ transactions: [{ id: 1 }], continuationKey: 'next' })
    })

    it('refuse une réponse sans tableau de transactions', () => {
        expect(() => parseBankTransactionsPage({ continuation_key: null })).toThrow()
    })

    it('normalise les dates en minuit UTC', () => {
        expect(parseBankDate('2026-12-08')?.toISOString()).toBe('2026-12-08T00:00:00.000Z')
        expect(parseBankDate('2026-12-08T23:42:00+02:00')?.toISOString())
            .toBe('2026-12-08T00:00:00.000Z')
        expect(parseBankDate('nope')).toBeNull()
    })

    it('espace les identifiants externes par compte pour éviter les collisions', () => {
        const first = buildBankExternalId('hash-a', 'entry-1')
        const second = buildBankExternalId('hash-b', 'entry-1')

        expect(first).not.toBe(second)
        expect(first).toBe(buildBankExternalId('hash-a', 'entry-1'))
        expect(first).toMatch(/^[0-9a-f]{16}:entry-1$/)
        expect(buildBankExternalId('hash-a', null)).toBeNull()
        expect(buildBankExternalId('hash-a', 'x'.repeat(200))?.length).toBe(81)
    })
})

describe('reconstruction du solde initial', () => {
    it('déduit les mouvements du solde bancaire', () => {
        expect(calculateOpeningBalance(-952.28, -100)).toBe(-852.28)
        expect(calculateOpeningBalance(1000, 250.5555)).toBe(749.445)
    })
})
