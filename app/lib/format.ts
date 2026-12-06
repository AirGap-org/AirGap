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

export function formatRate(value: Formattable): string {
  return `${rateFormatter.format(toNumber(value))} %`
}
