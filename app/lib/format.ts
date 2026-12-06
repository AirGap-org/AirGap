const currencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

const percentFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})

const rateFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
})

const decimalFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})

type Formattable = number | string | null | undefined

type CurrencyOptions = {
  maximumFractionDigits?: number
}

function toNumber(value: Formattable): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function formatCurrency(value: Formattable, options: CurrencyOptions = {}): string {
  const amount = toNumber(value)
  const { maximumFractionDigits } = options
  if (maximumFractionDigits === undefined) return currencyFormatter.format(amount)

  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits,
  }).format(amount)
}

export function formatSignedCurrency(value: Formattable, options: CurrencyOptions = {}): string {
  const amount = toNumber(value)
  const sign = amount >= 0 ? '+' : '-'
  return `${sign} ${formatCurrency(Math.abs(amount), options)}`
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '-'
  const formatted = percentFormatter.format(value)
  return `${value > 0 ? '+' : ''}${formatted}%`
}

export function formatRate(value: Formattable, options: { maximumFractionDigits?: number } = {}): string {
  const { maximumFractionDigits = 0 } = options
  const formatter = maximumFractionDigits === 0
      ? rateFormatter
      : new Intl.NumberFormat('fr-FR', { maximumFractionDigits })
  return `${formatter.format(toNumber(value))} %`
}

/**
 * Format compact stable entre Node et le navigateur (`notation: 'compact'`
 * d'Intl rend « 0,0 k € » côté serveur et « 0 k € » côté client, ce qui casse
 * l'hydratation).
 */
export function formatCompactCurrency(value: Formattable): string {
  const amount = toNumber(value)
  const abs = Math.abs(amount)

  if (abs >= 1_000_000) {
    return `${decimalFormatter.format(amount / 1_000_000)} M €`
  }
  if (abs >= 1_000) {
    return `${decimalFormatter.format(amount / 1_000)} k €`
  }

  return `${decimalFormatter.format(amount)} €`
}

