import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import Icon from './Icon'
import { dismissToast, getToasts, subscribeToasts } from '../services/toasts'
import { t } from '../i18n/i18n'

/** Long enough to read and to reach Undo. */
const SHOWN_MS = 8000

/** A closed toast is gone from the page at once; a picture of it fades where it was. */
function fadeOut(node) {
  const { left, top, width } = node.getBoundingClientRect()
  const ghost = node.cloneNode(true)
  ghost.removeAttribute('data-toast')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  ghost.classList.add('toast-leaving')
  Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${width}px` })
  ghost.addEventListener('animationend', () => ghost.remove())
  document.body.append(ghost)
}

function Toast({ toast }) {
  const nodeRef = useRef(null)
  const [held, setHeld] = useState(false)
  const isError = toast.kind === 'error'

  // The time starts over when the pointer or the focus leaves; an error waits to be closed.
  useEffect(() => {
    if (held || isError) return undefined
    const timer = setTimeout(() => dismissToast(toast.id), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [held, isError, toast])

  useLayoutEffect(() => {
    const node = nodeRef.current
    return () => {
      if (!getToasts().some((other) => other.id === toast.id)) fadeOut(node)
    }
  }, [toast.id])

  return (
    <div
      ref={nodeRef}
      data-toast
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="toast-arriving pointer-events-auto flex items-center gap-3 max-w-xl px-3 py-2 rounded-md bg-surface-raised text-ink text-sm shadow-raised"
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
          className="shrink-0 px-2 rounded-sm font-semibold text-accent-text hover:bg-surface-hover"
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
