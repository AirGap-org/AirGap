type Account = {
  id: string
  accountName: string
  accountType?: string
  accountTypeLabel?: string
  openingBalance?: number | string
  currentBalance?: number | string
  isArchived?: boolean
}

type AccountsResponse = {
  accounts?: Account[]
}

export function useAccounts() {
  const dataVersion = useState('data-version', () => 0)
  const requestFetch = useRequestFetch()

  const { data, pending, refresh } = useAsyncData(
      'accounts',
      () => requestFetch<AccountsResponse>('/api/accounts'),
      { default: () => ({ accounts: [] }) },
  )

  watch(dataVersion, () => refresh())

  const accounts = computed<Account[]>(() => data.value?.accounts ?? [])

  return { accounts, pending, refresh }
}
