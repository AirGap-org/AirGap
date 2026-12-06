type Category = {
  id: string
  name: string
  typeTransaction?: string
  isDefault?: boolean
}

type CategoriesResponse = {
  categories?: Category[]
}

export function useCategories() {
  const dataVersion = useState('data-version', () => 0)
  const requestFetch = useRequestFetch()

  const { data, pending, refresh } = useAsyncData(
      'categories',
      () => requestFetch<CategoriesResponse | Category[]>('/api/categories'),
      { default: () => ({ categories: [] }) },
  )

  watch(dataVersion, () => refresh())

  const categories = computed<Category[]>(() => {
    const value = data.value
    if (Array.isArray(value)) return value
    return value?.categories ?? []
  })

  return { categories, pending, refresh }
}
