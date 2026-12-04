import { useEffect, useRef } from 'react'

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
    'px-3 py-1.5 rounded text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500'

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="export-prompt-title"
      aria-describedby="export-prompt-body"
    >
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-md p-5">
        <h2 id="export-prompt-title" className="text-base font-semibold text-gray-100">
          {kind === 'exists' ? `"${name}" already exists` : 'Export failed'}
        </h2>
        <p id="export-prompt-body" className="mt-2 text-sm text-gray-300 break-words select-text">
          {kind === 'exists'
            ? 'Replace it with this thumbnail, or save this one next to it as a numbered copy?'
            : message}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {kind === 'exists' ? (
            <>
              <button ref={safeRef} className={`${button} bg-gray-800 text-gray-100 hover:bg-gray-700`} onClick={() => onChoose('cancel')}>
                Cancel
              </button>
              <button className={`${button} bg-gray-800 text-gray-100 hover:bg-gray-700`} onClick={() => onChoose('keep')}>
                Keep both
              </button>
              <button className={`${button} bg-red-700 text-white hover:bg-red-600`} onClick={() => onChoose('replace')}>
                Replace
              </button>
            </>
          ) : (
            <button ref={safeRef} className={`${button} bg-accent-600 text-black hover:bg-accent-500`} onClick={() => onChoose('cancel')}>
              OK
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ExportPromptModal
