import { useEffect, useState, useSyncExternalStore } from 'react'
import Icon from './Icon'
import { dismissToast, getToasts, subscribeToasts } from '../services/toasts'
import { t } from '../i18n/i18n'

/** Long enough to read and to reach Undo. */
const SHOWN_MS = 8000

function Toast({ toast }) {
  const [held, setHeld] = useState(false)
  const isError = toast.kind === 'error'

  // The time starts over when the pointer or the focus leaves; an error waits to be closed.
  useEffect(() => {
    if (held || isError) return undefined
    const timer = setTimeout(() => dismissToast(toast.id), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [held, isError, toast.id])

  return (
    <div
      data-toast
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex items-center gap-3 max-w-xl px-3 py-2 rounded-md bg-surface-raised text-ink text-sm shadow-raised"
    >
      {isError && <span className="text-danger-text shrink-0"><Icon name="alert" /></span>}
      <span className="min-w-0 break-words select-text">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            dismissToast(toast.id)
            toast.action.run()
          }}
          className="shrink-0 px-2 py-1 rounded-sm font-semibold text-accent-text hover:bg-surface-hover"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label={t('toast.close')}
        title={t('toast.close')}
        className="icon-button flex items-center justify-center rounded-sm text-ink-secondary hover:text-ink hover:bg-surface-hover"
      >
        <Icon name="close" />
      </button>
    </div>
  )
}

/** The messages of services/toasts.js. Both regions are always there, so a screen reader hears each one. */
function Toasts() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts)
  const show = (error) =>
    toasts.filter((toast) => (toast.kind === 'error') === error).map((toast) => <Toast key={toast.id} toast={toast} />)
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4">
      <div role="alert" className="flex flex-col items-center gap-2">{show(true)}</div>
      <div role="status" className="flex flex-col items-center gap-2">{show(false)}</div>
    </div>
  )
}

export default Toasts
