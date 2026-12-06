import { nextTick, onMounted, onUnmounted, watch, type Ref } from 'vue'

/**
 * Focus trap, fermeture par Échap, verrouillage du scroll et restitution du focus
 * pour une surface modale (dialog, bottom sheet).
 */
export function useDialogFocus(
    isOpen: () => boolean,
    dialogRef: Ref<HTMLElement | null>,
    close: () => void,
) {
  let previouslyFocused: HTMLElement | null = null

  function getFocusable(): HTMLElement[] {
    if (!dialogRef.value) return []
    return Array.from(dialogRef.value.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.offsetParent !== null || element === document.activeElement)
  }

  async function focusFirst() {
    await nextTick()
    const focusable = getFocusable()
    const preferred = focusable.find((element) => element.hasAttribute('data-autofocus')) || focusable[0] || dialogRef.value
    preferred?.focus?.()
  }

  function onKeydown(event: KeyboardEvent) {
    if (!isOpen()) return

    if (event.key === 'Escape') {
      close()
      return
    }

    if (event.key !== 'Tab') return

    const focusable = getFocusable()
    if (!focusable.length) {
      event.preventDefault()
      dialogRef.value?.focus()
      return
    }

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (!first || !last) return

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  watch(isOpen, (open) => {
    if (typeof document === 'undefined') return

    document.body.style.overflow = open ? 'hidden' : ''

    if (open) {
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
      focusFirst()
    } else {
      previouslyFocused?.focus?.()
      previouslyFocused = null
    }
  })

  onMounted(() => document.addEventListener('keydown', onKeydown))
  onUnmounted(() => {
    document.removeEventListener('keydown', onKeydown)
    document.body.style.overflow = ''
    previouslyFocused?.focus?.()
  })

  return { getFocusable, focusFirst }
}
