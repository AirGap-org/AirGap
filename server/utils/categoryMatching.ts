export type CategoryCandidate = {
    id: string
    name: string
    typeTransaction: string
}

export const normalizeCategoryName = (value = '') => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' et ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export const findBestCategoryMatch = (
    prediction: string,
    candidates: CategoryCandidate[]
): CategoryCandidate | undefined => {
    const normalizedPrediction = normalizeCategoryName(prediction)
    const predictionTokens = normalizedPrediction.split(/\s+/).filter(Boolean)

    return candidates
        .map((category) => {
            const normalizedCategory = normalizeCategoryName(category.name)
            const categoryTokens = normalizedCategory.split(/\s+/).filter(Boolean)

            let score = 0
            if (normalizedCategory === normalizedPrediction) score += 100

            predictionTokens.forEach((token) => {
                if (categoryTokens.includes(token)) score += 10
            })

            categoryTokens.forEach((token) => {
                if (predictionTokens.includes(token)) score += 5
            })

            if (normalizedPrediction.includes(normalizedCategory) || normalizedCategory.includes(normalizedPrediction)) {
                score += 25
            }

            return { category, score }
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)[0]?.category
}

/**
 * Résout une catégorie prédite dans une liste déjà chargée.
 * Aucune requête SQL : la liste est chargée une fois par requête HTTP.
 */
export const resolveCategoryId = (
    prediction: string,
    typeTransaction: 'depense' | 'revenu' | 'non_categorise',
    categories: CategoryCandidate[]
): string | null => {
    const normalizedPrediction = normalizeCategoryName(prediction)

    const exactMatch = categories.find((category) =>
        normalizeCategoryName(category.name) === normalizedPrediction
    )

    if (exactMatch) return exactMatch.id

    const sameTypeCategories = categories.filter((category) => category.typeTransaction === typeTransaction)
    const bestMatch = findBestCategoryMatch(prediction, sameTypeCategories)
    if (bestMatch) return bestMatch.id

    const fallback = categories.find((category) => {
        const normalized = normalizeCategoryName(category.name)
        if (typeTransaction === 'non_categorise') {
            return normalized.includes('non categorise') || normalized.includes('virement')
        }
        return false
    })

    return fallback?.id ?? null
}
