import { useEffect, useRef } from 'react'
import { buttonText } from '../../modules/commands/buttonText'
import { t } from '../../i18n/i18n'

/**
 * Two questions the export can ask. 'exists': the file is already there; Replace, Keep both
 * or Cancel (Cancel has focus, so Enter never overwrites). 'error': why nothing was saved.
 * `onChoose('replace' | 'keep' | 'cancel')`; an error only has 'cancel' (OK).
 */
function ExportPromptModal({ kind, path, message, onChoose }) {
  const safeRef = useRef(null)
  const dialogRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    safeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onChoose('cancel')
      } else if (e.key === 'Tab') {
        // Keep focus on the dialog's buttons: Tab and Shift+Tab wrap, and focus that
        // somehow sits outside is pulled back in.
        const stops = [...(dialogRef.current?.querySelectorAll('button:not([disabled])') ?? [])]
        if (stops.length === 0) return
        const index = stops.indexOf(document.activeElement)
        const next = index === -1 ? (e.shiftKey ? stops.length - 1 : 0) : (index + (e.shiftKey ? -1 : 1) + stops.length) % stops.length
        e.preventDefault()
        stops[next].focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [onChoose])

  const name = path ? path.split(/[\\/]/).pop() : ''
  const button =
    'px-3 py-1.5 rounded-sm text-md'

  return (
    <div
      className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4"
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="export-prompt-title"
      aria-describedby="export-prompt-body"
    >
      <div className="bg-surface-raised rounded-lg shadow-dialog w-full max-w-md p-5">
        <h2 id="export-prompt-title" className="text-lg font-semibold text-ink">
          {kind === 'exists' ? t('exportPrompt.exists', { name }) : t('exportPrompt.failed')}
        </h2>
        <p id="export-prompt-body" className="mt-2 text-md text-ink-secondary break-words select-text">
          {kind === 'exists'
            ? t('exportPrompt.question')
            : message}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {kind === 'exists' ? (
            <>
              <button ref={safeRef} className={`${button} bg-surface-panel text-ink hover:bg-surface-hover`} onClick={() => onChoose('cancel')}>
                {buttonText(t('common.cancel'))}
              </button>
              <button className={`${button} bg-surface-panel text-ink hover:bg-surface-hover`} onClick={() => onChoose('keep')}>
                {buttonText(t('exportPrompt.keepBoth'))}
              </button>
              <button className={`${button} bg-danger text-on-danger font-semibold`} onClick={() => onChoose('replace')}>
                {buttonText(t('common.replace'))}
              </button>
            </>
          ) : (
            <button ref={safeRef} className={`${button} bg-accent-fill text-on-accent hover:bg-accent-fill-hover`} onClick={() => onChoose('cancel')}>
              {buttonText('OK')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ExportPromptModal
