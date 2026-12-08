import { describe, expect, it } from 'vitest'
import {
  AI_CLASSIFY_BATCH_SIZE,
  BULK_CATEGORY_MAX_IDS,
  chunkArray,
  groupTransactionIdsByCategory,
  selectUncategorizedTransactions,
} from '../../app/lib/aiCategorization'

const transaction = (overrides: Record<string, unknown> = {}) => ({
  id: 'tx-1',
  description: 'CARREFOUR MARKET',
  amount: -42.5,
  category: 'Non catégorisé',
  categoryId: 'default-non-categorise',
  typeTransaction: 'depense',
  transferId: null,
  ...overrides,
})

describe('aiCategorization', () => {
  it('expose des tailles de lots compatibles avec les endpoints', () => {
    expect(AI_CLASSIFY_BATCH_SIZE).toBe(200)
    expect(BULK_CATEGORY_MAX_IDS).toBe(500)
  })

  it('ne sélectionne que les transactions catégorisables', () => {
    const target = transaction()
    const withoutCategory = transaction({ id: 'tx-6', category: null, categoryId: null })
    const selected = selectUncategorizedTransactions([
      target,
      withoutCategory,
      transaction({ id: 'tx-2', category: 'Alimentation & Quotidien', categoryId: 'cat-1' }),
      transaction({ id: 'tx-3', typeTransaction: 'transfert' }),
      transaction({ id: 'tx-4', transferId: 'transfer-1' }),
      transaction({ id: 'tx-5', description: '   ' }),
      transaction({ id: '' }),
    ])

    expect(selected).toEqual([target, withoutCategory])
  })

  it('découpe les lots sans perdre de transaction', () => {
    const items = Array.from({ length: 450 }, (_, index) => index)
    const chunks = chunkArray(items, AI_CLASSIFY_BATCH_SIZE)

    expect(chunks).toHaveLength(3)
    expect(chunks[0]).toHaveLength(200)
    expect(chunks[1]).toHaveLength(200)
    expect(chunks[2]).toHaveLength(50)
    expect(chunks.flat()).toEqual(items)
  })

  it('gère une taille de lot invalide', () => {
    expect(chunkArray([1, 2, 3], 0)).toEqual([[1], [2], [3]])
    expect(chunkArray([], 10)).toEqual([])
  })

  it('groupe les identifiants par catégorie résolue', () => {
    const grouped = groupTransactionIdsByCategory([
      { id: 'tx-1', selectedCategoryId: 'cat-a' },
      { id: 'tx-2', selectedCategoryId: 'cat-a' },
      { id: 'tx-3', selectedCategoryId: 'cat-b' },
      { id: 'tx-4', selectedCategoryId: null },
      { id: 'tx-5' },
      { id: null, selectedCategoryId: 'cat-c' },
    ])

    expect(grouped.get('cat-a')).toEqual(['tx-1', 'tx-2'])
    expect(grouped.get('cat-b')).toEqual(['tx-3'])
    expect(grouped.has('cat-c')).toBe(false)
    expect(grouped.size).toBe(2)
  })
})
