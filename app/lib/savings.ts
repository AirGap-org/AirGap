export const MONTH_LABELS = [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.',
] as const

export type SavingsMovement = {
    typeTransaction: string
    transferDirection?: string | null
    amount: number | string
    date: string | Date
}

export type MonthlyFlow = {
    month: number
    label: string
    deposits: number
    withdrawals: number
    net: number
}

export type InterestPoint = {
    month: number
    label: string
    interest: number
}

export type EvolutionPoint = {
    month: number
    label: string
    balance: number
}

const amountOf = (movement: SavingsMovement): number => Math.abs(Number(movement.amount) || 0)

/** Sens d'un mouvement sur le solde du compte : + crédit, − débit. */
export const signedMovement = (movement: SavingsMovement): number => {
    const amount = amountOf(movement)
    if (movement.typeTransaction === 'transfert') {
        return movement.transferDirection === 'in' ? amount : -amount
    }
    return movement.typeTransaction === 'revenu' ? amount : -amount
}

const emptyMonths = (): MonthlyFlow[] =>
    MONTH_LABELS.map((label, index) => ({
        month: index + 1,
        label,
        deposits: 0,
        withdrawals: 0,
        net: 0,
    }))

/**
 * Versements et retraits mensuels d'un compte d'épargne.
 * Un versement est un virement entrant, un retrait un virement sortant.
 */
export const buildMonthlyFlows = (
    movements: SavingsMovement[],
    year: number
): MonthlyFlow[] => {
    const months = emptyMonths()

    for (const movement of movements) {
        const date = new Date(movement.date)
        if (date.getFullYear() !== year) continue
        if (movement.typeTransaction !== 'transfert') continue

        const bucket = months[date.getMonth()]
        if (!bucket) continue

        if (movement.transferDirection === 'in') {
            bucket.deposits += amountOf(movement)
        } else {
            bucket.withdrawals += amountOf(movement)
        }
    }

    return months.map((month) => ({ ...month, net: month.deposits - month.withdrawals }))
}

/**
 * Évolution de l'épargne mois par mois sur l'année.
 * Le solde de début d'année est reconstitué à partir du solde courant.
 */
export const buildSavingsEvolution = (
    movements: SavingsMovement[],
    currentBalance: number,
    year: number
): EvolutionPoint[] => {
    const startOfYear = new Date(year, 0, 1)
    const endOfYear = new Date(year + 1, 0, 1)

    const afterStart = movements.filter((movement) => new Date(movement.date) >= startOfYear)
    const opening = (Number(currentBalance) || 0) - afterStart.reduce((sum, movement) => sum + signedMovement(movement), 0)

    let running = opening
    const points: EvolutionPoint[] = [{ month: 0, label: 'Début', balance: running }]

    for (let month = 0; month < 12; month++) {
        const monthStart = new Date(year, month, 1)
        const monthEnd = new Date(year, month + 1, 1)
        if (monthStart >= endOfYear) break

        running += movements
            .filter((movement) => {
                const date = new Date(movement.date)
                return date >= monthStart && date < monthEnd
            })
            .reduce((sum, movement) => sum + signedMovement(movement), 0)

        points.push({
            month: month + 1,
            label: MONTH_LABELS[month] ?? '',
            balance: running,
        })
    }

    return points
}

/**
 * Projection d'intérêts à solde constant : `solde × taux ÷ 12` par mois,
 * cumulés sur 12 mois (intérêts simples, hors fiscalité).
 */
export const buildInterestProjection = (
    balance: number,
    rate: number,
    months = 12
): InterestPoint[] => {
    const monthly = ((Number(balance) || 0) * (Number(rate) || 0)) / 100 / 12

    return Array.from({ length: months }, (_, index) => ({
        month: index + 1,
        label: MONTH_LABELS[index] ?? '',
        interest: monthly * (index + 1),
    }))
}

export const estimateAnnualInterest = (balance: number, rate: number): number =>
    ((Number(balance) || 0) * (Number(rate) || 0)) / 100
