import { useEffect, useRef } from 'react'
import { useStableCallback } from './useStableCallback'

const CAN_HAVE_FOCUS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'

// Tests' DOM has no layout, and no checkVisibility.
const canHaveFocus = (element) => element.tabIndex >= 0 && (element.checkVisibility?.() ?? true)

/**
 * The keys and the focus of a modal dialog. On opening, focus goes to `firstRef`; Tab and
 * Shift+Tab go round the dialog's controls and never reach the page behind; Esc closes; on
 * closing, focus returns to where it was. `onKey(event)` may take a key first by returning true.
 *
 * Tab is handled here and not by the browser because Safari's engine, which the Mac app uses,
 * skips buttons unless the system is told otherwise.
 */
export function useDialog(onClose, onKey) {
  const dialogRef = useRef(null)
  const firstRef = useRef(null)

  const handleKey = useStableCallback((e) => {
    if (onKey?.(e)) {
      e.preventDefault()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      const stops = [...(dialogRef.current?.querySelectorAll(CAN_HAVE_FOCUS) ?? [])].filter(canHaveFocus)
      const at = stops.indexOf(document.activeElement)
      const next = at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length
      stops[next]?.focus()
    }
  })

  useEffect(() => {
    const opener = document.activeElement
    firstRef.current?.focus()
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [handleKey])

  return { dialogRef, firstRef }
}
