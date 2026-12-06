import { describe, expect, it } from 'vitest'
import {
  findBestCategoryMatch,
  normalizeCategoryName,
  resolveCategoryId,
  type CategoryCandidate,
} from '../../server/utils/categoryMatching'

const categories: CategoryCandidate[] = [
  { id: 'food', name: 'Alimentation & Quotidien', typeTransaction: 'depense' },
  { id: 'salary', name: 'Salaire & Pro', typeTransaction: 'revenu' },
  { id: 'uncategorized', name: 'Non catégorisé', typeTransaction: 'non_categorise' },
]

describe('normalizeCategoryName', () => {
  it('supprime accents, casse et ponctuation', () => {
    expect(normalizeCategoryName('Alimentation & Quotidien')).toBe('alimentation et quotidien')
    expect(normalizeCategoryName('Non catégorisé')).toBe('non categorise')
  })
})

describe('findBestCategoryMatch', () => {
  it('retrouve la meilleure catégorie par mots', () => {
    expect(findBestCategoryMatch('Courses alimentation', categories)?.id).toBe('food')
  })
})

describe('resolveCategoryId', () => {
  it('privilégie la correspondance exacte', () => {
    expect(resolveCategoryId('alimentation et quotidien', 'depense', categories)).toBe('food')
  })

  it('respecte le type de transaction', () => {
    expect(resolveCategoryId('prime salaire', 'depense', categories)).toBeNull()
    expect(resolveCategoryId('prime salaire', 'revenu', categories)).toBe('salary')
  })

  it('retombe sur « Non catégorisé » pour les virements', () => {
    expect(resolveCategoryId('inconnu', 'non_categorise', categories)).toBe('uncategorized')
  })
})
