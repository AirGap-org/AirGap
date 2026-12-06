import { describe, expect, it, vi } from 'vitest'
import { importInBatches } from '../../app/lib/importBatches'

const makeTransactions = (count: number) => Array.from({ length: count }, (_, index) => ({ index }))

describe('importInBatches', () => {
  it('découpe, classe et importe chaque lot', async () => {
    const classify = vi.fn(async (batch: { index: number }[]) => batch)
    const save = vi.fn(async (batch: { index: number }[]) => ({ count: batch.length }))
    const progress: Array<[number, number]> = []

    const summary = await importInBatches(makeTransactions(1200), {
      batchSize: 500,
      classify,
      save,
      onProgress: (done, total) => progress.push([done, total]),
    })

    expect(classify).toHaveBeenCalledTimes(3)
    expect(classify.mock.calls.map(([batch]) => batch.length)).toEqual([500, 500, 200])
    expect(summary).toMatchObject({ imported: 1200, skipped: 0, batches: 3, failedBatches: 0 })
    expect(progress).toEqual([[500, 1200], [1000, 1200], [1200, 1200]])
  })

  it('continue les lots suivants quand un lot échoue', async () => {
    const classify = vi.fn(async (batch: { index: number }[]) => batch)
    const save = vi.fn(async (batch: { index: number }[]) => {
      if (batch[0]?.index === 500) throw new Error('Erreur lot 2')
      return { count: batch.length }
    })

    const summary = await importInBatches(makeTransactions(1200), {
      batchSize: 500,
      classify,
      save,
    })

    expect(save).toHaveBeenCalledTimes(3)
    expect(summary).toMatchObject({ imported: 700, batches: 3, failedBatches: 1 })
    expect(summary.errors).toEqual(['Erreur lot 2'])
  })

  it('agrège les lignes ignorées signalées par l’API', async () => {
    const classify = vi.fn(async (batch: { index: number }[]) => batch)
    const save = vi.fn(async () => ({ count: 3, skipped: [{ index: 1 }, { index: 2 }] }))

    const summary = await importInBatches(makeTransactions(5), {
      batchSize: 5,
      classify,
      save,
    })

    expect(summary).toMatchObject({ imported: 3, skipped: 2, batches: 1, failedBatches: 0 })
  })

  it('ne fait aucun appel sur une liste vide', async () => {
    const classify = vi.fn(async (batch: never[]) => batch)
    const save = vi.fn(async () => ({ count: 0 }))

    const summary = await importInBatches([], { classify, save })

    expect(classify).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    expect(summary).toMatchObject({ imported: 0, batches: 0, failedBatches: 0 })
  })
})
