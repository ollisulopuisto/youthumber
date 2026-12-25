import { buttonText } from '../../modules/commands/buttonText'
import { useDialog } from '../../hooks/useDialog'
import { t } from '../../i18n/i18n'

/**
 * Two questions the export can ask. 'exists': the file is already there; Replace, Keep both
 * or Cancel (Cancel has focus, so Enter never overwrites). 'error': why nothing was saved.
 * `onChoose('replace' | 'keep' | 'cancel')`; an error only has 'cancel' (OK).
 */
function ExportPromptModal({ kind, path, message, onChoose }) {
  const { dialogRef, firstRef } = useDialog(() => onChoose('cancel'))
  const name = path ? path.split(/[\\/]/).pop() : ''
  const button =
    'px-3 rounded-sm text-md'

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
              <button ref={firstRef} className={`${button} bg-surface-panel text-ink hover:bg-surface-hover`} onClick={() => onChoose('cancel')}>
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
            <button ref={firstRef} className={`${button} bg-accent-fill text-on-accent hover:bg-accent-fill-hover`} onClick={() => onChoose('cancel')}>
              {buttonText('OK')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ExportPromptModal
