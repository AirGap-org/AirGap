/**
 * Découpage de l'import CSV en lots pour rester sous les limites des endpoints
 * `classify` (500 transactions) et `import`, et pour éviter une requête unique
 * démesurée sur les gros fichiers.
 */

export const IMPORT_BATCH_SIZE = 500

export type ImportBatchSaveResponse = {
  count?: number
  skipped?: unknown[]
}

export type ImportBatchOptions<T> = {
  batchSize?: number
  classify: (batch: T[]) => Promise<T[]>
  save: (batch: T[]) => Promise<ImportBatchSaveResponse>
  onProgress?: (done: number, total: number) => void
}

export type ImportBatchSummary = {
  imported: number
  skipped: number
  batches: number
  failedBatches: number
  errors: string[]
}

export async function importInBatches<T>(
  transactions: readonly T[],
  options: ImportBatchOptions<T>,
): Promise<ImportBatchSummary> {
  const { batchSize = IMPORT_BATCH_SIZE, classify, save, onProgress } = options
  const effectiveBatchSize = Math.max(1, Math.floor(batchSize))
  const summary: ImportBatchSummary = {
    imported: 0,
    skipped: 0,
    batches: 0,
    failedBatches: 0,
    errors: [],
  }

  for (let offset = 0; offset < transactions.length; offset += effectiveBatchSize) {
    const batch = transactions.slice(offset, offset + effectiveBatchSize)
    summary.batches += 1

    try {
      const classified = await classify(batch)
      const response = await save(classified ?? batch)
      summary.imported += Number(response?.count) || 0
      if (Array.isArray(response?.skipped)) summary.skipped += response.skipped.length
    } catch (error) {
      summary.failedBatches += 1
      summary.errors.push(error instanceof Error ? error.message : String(error))
    }

    onProgress?.(Math.min(offset + batch.length, transactions.length), transactions.length)
  }

  return summary
}
