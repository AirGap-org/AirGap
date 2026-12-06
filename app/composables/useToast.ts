type ToastTone = 'default' | 'positive' | 'negative'

type ToastOptions = {
  tone?: ToastTone
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
}

type ToastItem = {
  id: number
  message: string
  tone: ToastTone
  action?: ToastOptions['action']
}

const timers = new Map<number, ReturnType<typeof setTimeout>>()
let counter = 0

export function useToast() {
  const toasts = useState<ToastItem[]>('toasts', () => [])

  function dismiss(id: number) {
    const timer = timers.get(id)
    if (timer) clearTimeout(timer)
    timers.delete(id)
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function show(message: string, options: ToastOptions = {}) {
    const id = ++counter
    const tone = options.tone ?? 'default'
    const duration = options.duration ?? 4500

    toasts.value = [...toasts.value, { id, message, tone, action: options.action }]

    if (duration > 0) {
      timers.set(id, setTimeout(() => dismiss(id), duration))
    }

    return id
  }

  function runAction(toast: ToastItem) {
    toast.action?.onClick()
    dismiss(toast.id)
  }

  return { toasts, show, dismiss, runAction }
}
