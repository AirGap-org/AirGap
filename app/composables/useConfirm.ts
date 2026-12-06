import { reactive } from 'vue'

type ConfirmTone = 'danger' | 'default'

type ConfirmOptions = {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: ConfirmTone
}

type ConfirmState = {
  open: boolean
  options: ConfirmOptions | null
  resolve: ((value: boolean) => void) | null
}

const state = reactive<ConfirmState>({
  open: false,
  options: null,
  resolve: null,
})

export function useConfirm() {
  function confirm(options: ConfirmOptions): Promise<boolean> {
    if (state.open) {
      state.resolve?.(false)
    }

    return new Promise((resolve) => {
      state.options = options
      state.resolve = resolve
      state.open = true
    })
  }

  function resolve(value: boolean) {
    const resolver = state.resolve
    state.open = false
    state.resolve = null
    resolver?.(value)
  }

  return { state, confirm, resolve }
}
