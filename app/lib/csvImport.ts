/**
 * Parsing des CSV bancaires : montants français, colonnes Débit/Crédit,
 * dates jj/mm/aaaa et détection d'encodage. Fonctions pures pour être
 * testables sans navigateur.
 */

export type CsvRow = Record<string, string | undefined>

export type ImportedCsvTransaction = {
  date: Date
  description: string
  amount: number
  accountId: string
  selectedCategoryId: null
  status: 'missing_category'
}

export type CsvTransformResult =
  | { ok: true; transaction: ImportedCsvTransaction }
  | { ok: false; reason: string }

export type AmountColumns =
  | { kind: 'single'; key: string }
  | { kind: 'debit-credit'; debitKey?: string; creditKey?: string }

const AMOUNT_HEADER = /montant|amount/i
const DEBIT_HEADER = /d[ée]bit/i
const CREDIT_HEADER = /cr[ée]dit/i
const DATE_HEADER = /date/i
const DATE_VALUE_HEADER = /valeur/i
const DESCRIPTION_HEADER = /libell|label|description/i
const CURRENCY_SYMBOLS = /[\s\u00a0\u202f€$£]/g

export function findAmountColumns(row: CsvRow): AmountColumns | null {
  const keys = Object.keys(row)
  const single = keys.find((key) => AMOUNT_HEADER.test(key))
  if (single) return { kind: 'single', key: single }

  const debitKey = keys.find((key) => DEBIT_HEADER.test(key))
  const creditKey = keys.find((key) => CREDIT_HEADER.test(key))
  if (debitKey || creditKey) return { kind: 'debit-credit', debitKey, creditKey }

  return null
}

export function parseAmountValue(raw: unknown): number {
  if (raw === null || raw === undefined) return Number.NaN

  let value = String(raw).trim()
  if (!value) return Number.NaN

  let negative = false
  if (value.startsWith('(') && value.endsWith(')')) {
    negative = true
    value = value.slice(1, -1)
  }

  value = value.replace(CURRENCY_SYMBOLS, '')
  if (value.includes('-')) negative = true
  value = value.replace(/-/g, '')

  const commaCount = (value.match(/,/g) ?? []).length
  const dotCount = (value.match(/\./g) ?? []).length

  if (commaCount > 0 && dotCount > 0) {
    if (value.lastIndexOf(',') > value.lastIndexOf('.')) {
      value = value.replace(/\./g, '').replace(',', '.')
    } else {
      value = value.replace(/,/g, '')
    }
  } else if (commaCount > 1) {
    value = value.replace(/,/g, '')
  } else if (commaCount === 1) {
    value = value.replace(',', '.')
  } else if (dotCount > 1) {
    value = value.replace(/\./g, '')
  }

  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed)) return Number.NaN

  return negative ? -Math.abs(parsed) : parsed
}

export function parseCsvDate(raw: unknown): Date {
  const value = String(raw ?? '').trim()
  if (!value) return new Date()

  const dayFirst = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[T\s].*)?$/.exec(value)
  if (dayFirst) {
    const day = Number(dayFirst[1])
    const month = Number(dayFirst[2])
    const rawYear = Number(dayFirst[3])
    const year = rawYear < 100 ? 2000 + rawYear : rawYear
    return new Date(Date.UTC(year, month - 1, day))
  }

  const yearFirst = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s].*)?$/.exec(value)
  if (yearFirst) {
    return new Date(Date.UTC(Number(yearFirst[1]), Number(yearFirst[2]) - 1, Number(yearFirst[3])))
  }

  return new Date(value)
}

function resolveAmount(row: CsvRow, columns: AmountColumns): number {
  if (columns.kind === 'single') {
    return parseAmountValue(row[columns.key])
  }

  const debit = columns.debitKey ? parseAmountValue(row[columns.debitKey]) : Number.NaN
  const credit = columns.creditKey ? parseAmountValue(row[columns.creditKey]) : Number.NaN

  if (Number.isFinite(debit) && debit !== 0) return -Math.abs(debit)
  if (Number.isFinite(credit) && credit !== 0) return Math.abs(credit)
  if (Number.isFinite(debit)) return -Math.abs(debit)
  if (Number.isFinite(credit)) return Math.abs(credit)

  return Number.NaN
}

export function transformCsvRow(row: CsvRow, accountId: string): CsvTransformResult {
  const amountColumns = findAmountColumns(row)
  if (!amountColumns) {
    return { ok: false, reason: 'Aucune colonne de montant reconnue' }
  }

  const amount = resolveAmount(row, amountColumns)
  if (!Number.isFinite(amount)) {
    return { ok: false, reason: 'Montant illisible' }
  }

  const keys = Object.keys(row)
  const dateKey = keys.find((key) => DATE_HEADER.test(key) && !DATE_VALUE_HEADER.test(key))
  const descriptionKey = keys.find((key) => DESCRIPTION_HEADER.test(key))

  const date = dateKey ? parseCsvDate(row[dateKey]) : new Date()
  if (Number.isNaN(date.getTime())) {
    return { ok: false, reason: 'Date illisible' }
  }

  return {
    ok: true,
    transaction: {
      date,
      description: descriptionKey ? (row[descriptionKey] || 'Import CSV') : 'Import CSV',
      amount,
      accountId,
      selectedCategoryId: null,
      status: 'missing_category',
    },
  }
}

export type DecodedCsv = {
  text: string
  encoding: 'utf-8' | 'iso-8859-1'
}

export function decodeCsvBuffer(input: ArrayBuffer): DecodedCsv {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(input), encoding: 'utf-8' }
  } catch {
    return { text: new TextDecoder('iso-8859-1').decode(input), encoding: 'iso-8859-1' }
  }
}
