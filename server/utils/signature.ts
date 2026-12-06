import crypto from 'node:crypto'

const KEY = process.env.ENCRYPTION_KEY || ''

if (!KEY) {
    throw new Error('ENCRYPTION_KEY est requis pour calculer les signatures de transaction.')
}

const normalizeDescription = (description: string) => description.trim().toLowerCase()

const toDay = (date: Date | string) => new Date(date).toISOString().slice(0, 10)

const hmac = (payload: string) => crypto
    .createHmac('sha256', KEY)
    .update(payload)
    .digest('hex')

export type TransactionSignatureOptions = {
    accountId?: string | null
    occurrence?: number
}

/**
 * Ancienne signature (v1) : jour, montant absolu et libellé normalisé.
 * Conservée uniquement pour reconnaître les transactions importées avant la v2.
 */
export const legacyTransactionSignature = (date: Date | string, amount: number | string, description: string): string =>
    hmac(`${toDay(date)}|${Math.abs(Number(amount))}|${normalizeDescription(description)}`)

/**
 * Signature d'import v2 : inclut le compte, le montant signé et le numéro
 * d'occurrence dans le fichier. Deux achats identiques le même jour sont donc
 * conservés, tout en gardant un réimport idempotent.
 */
export const transactionSignature = (
    date: Date | string,
    amount: number | string,
    description: string,
    options: TransactionSignatureOptions = {}
): string => hmac([
    'v2',
    toDay(date),
    String(Number(amount)),
    normalizeDescription(description),
    options.accountId ?? '',
    String(options.occurrence ?? 0)
].join('|'))
