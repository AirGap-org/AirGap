export type CategorizableTransaction = {
  id: string
  description?: string | null
  amount?: number | string | null
  category?: string | null
  categoryId?: string | null
  typeTransaction?: string | null
  transferId?: string | null
}

const normalizeLabel = (value = '') => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim()

/**
 * À l'import, les transactions reçoivent la catégorie par défaut
 * « Non catégorisé » : elle ne doit pas être considérée comme catégorisée.
 */
const UNCATEGORIZED_NAMES = new Set([
  'non categorise',
  'non categorisee',
  'sans categorie',
])

export const isUncategorizedTransaction = (transaction: CategorizableTransaction): boolean =>
  !transaction.categoryId || UNCATEGORIZED_NAMES.has(normalizeLabel(transaction.category || ''))

export type ClassificationResult = {
  id?: string | null
  selectedCategoryId?: string | null
}

/**
 * L'endpoint `classify` plafonne les appels IA à 200 libellés uniques par
 * requête : on aligne la taille des lots pour ne perdre aucune transaction.
 */
export const AI_CLASSIFY_BATCH_SIZE = 200

/** `PATCH /api/transactions/bulk` accepte au plus 500 identifiants. */
export const BULK_CATEGORY_MAX_IDS = 500

/** Ne garde que les transactions qui peuvent encore être catégorisées. */
export const selectUncategorizedTransactions = <T extends CategorizableTransaction>(
  transactions: readonly T[],
): T[] => transactions.filter((transaction) =>
  Boolean(transaction.id)
  && Boolean(transaction.description?.trim())
  && isUncategorizedTransaction(transaction)
  && !transaction.transferId
  && transaction.typeTransaction !== 'transfert',
)

export const chunkArray = <T>(items: readonly T[], size: number): T[][] => {
  const chunkSize = Math.max(1, Math.floor(size))
  const chunks: T[][] = []

  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize))
  }

  return chunks
}

/** Regroupe les identifiants par catégorie résolue pour un seul appel bulk. */
export const groupTransactionIdsByCategory = (
  results: readonly ClassificationResult[],
): Map<string, string[]> => {
  const groups = new Map<string, string[]>()

  for (const result of results) {
    if (!result?.id || !result.selectedCategoryId) continue

    const ids = groups.get(result.selectedCategoryId) ?? []
    ids.push(result.id)
    groups.set(result.selectedCategoryId, ids)
  }

  return groups
}
