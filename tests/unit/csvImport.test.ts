import { describe, expect, it } from 'vitest'
import {
  decodeCsvBuffer,
  findAmountColumns,
  parseAmountValue,
  parseCsvDate,
  transformCsvRow,
} from '../../app/lib/csvImport'

describe('parseAmountValue', () => {
  it('accepte les montants français', () => {
    expect(parseAmountValue('1 234,56 €')).toBe(1234.56)
    expect(parseAmountValue('-12,34')).toBe(-12.34)
    expect(parseAmountValue('(45,00)')).toBe(-45)
    expect(parseAmountValue('1,234.56')).toBe(1234.56)
    expect(parseAmountValue('2 000')).toBe(2000)
  })

  it('renvoie NaN pour un montant vide ou illisible', () => {
    expect(parseAmountValue('')).toBeNaN()
    expect(parseAmountValue('abc')).toBeNaN()
    expect(parseAmountValue(undefined)).toBeNaN()
  })
})

describe('findAmountColumns', () => {
  it('reconnaît une colonne Montant', () => {
    expect(findAmountColumns({ Date: '', Montant: '10', Solde: '100' })).toEqual({ kind: 'single', key: 'Montant' })
  })

  it('reconnaît les colonnes Débit/Crédit et ignore Solde', () => {
    expect(findAmountColumns({ Date: '', 'Débit': '10', 'Crédit': '', Solde: '100' }))
      .toEqual({ kind: 'debit-credit', debitKey: 'Débit', creditKey: 'Crédit' })
    expect(findAmountColumns({ Date: '', Solde: '100' })).toBeNull()
  })
})

describe('parseCsvDate', () => {
  it('gère jj/mm/aaaa et aaaa-mm-jj', () => {
    expect(parseCsvDate('31/12/2025').toISOString()).toBe('2025-12-31T00:00:00.000Z')
    expect(parseCsvDate('2025-12-31').toISOString()).toBe('2025-12-31T00:00:00.000Z')
    expect(parseCsvDate('2025/12/31').toISOString()).toBe('2025-12-31T00:00:00.000Z')
    expect(parseCsvDate('05/01/2025').toISOString()).toBe('2025-01-05T00:00:00.000Z')
  })
})

describe('transformCsvRow', () => {
  it('transforme une ligne Débit/Crédit', () => {
    const debit = transformCsvRow({ Date: '31/12/2025', Libellé: 'Café', 'Débit': '12,50', 'Crédit': '', Solde: '100' }, 'account-1')
    expect(debit.ok).toBe(true)
    if (debit.ok) {
      expect(debit.transaction.amount).toBe(-12.5)
      expect(debit.transaction.description).toBe('Café')
      expect(debit.transaction.date.toISOString()).toBe('2025-12-31T00:00:00.000Z')
    }

    const credit = transformCsvRow({ Date: '2025-01-05', Libellé: 'Salaire', 'Débit': '', 'Crédit': '2 000,00' }, 'account-1')
    expect(credit.ok).toBe(true)
    if (credit.ok) expect(credit.transaction.amount).toBe(2000)
  })

  it('signale les lignes sans montant exploitable', () => {
    expect(transformCsvRow({ Date: '31/12/2025', Solde: '100' }, 'account-1'))
      .toEqual({ ok: false, reason: 'Aucune colonne de montant reconnue' })
    expect(transformCsvRow({ Date: '31/12/2025', Montant: 'abc' }, 'account-1'))
      .toEqual({ ok: false, reason: 'Montant illisible' })
  })
})

describe('decodeCsvBuffer', () => {
  it('décode l’UTF-8 par défaut', () => {
    const buffer = new TextEncoder().encode('Date;Libellé\n2025-01-05;Café').buffer as ArrayBuffer
    expect(decodeCsvBuffer(buffer)).toEqual({
      text: 'Date;Libellé\n2025-01-05;Café',
      encoding: 'utf-8',
    })
  })

  it('retombe sur ISO-8859-1', () => {
    const buffer = new Uint8Array([0x43, 0x61, 0x66, 0xe9]).buffer as ArrayBuffer
    expect(decodeCsvBuffer(buffer)).toEqual({ text: 'Café', encoding: 'iso-8859-1' })
  })
})
