import { useEffect, useRef, useState } from 'react'
import Icon from '../Icon'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { layerLabel } from '../../modules/commands/commands'
import { checkPicture } from '../../modules/thumbnail/pictureCheck'
import { LISTED_WIDTH } from '../../modules/thumbnail/safeAreas'
import { t } from '../../i18n/i18n'

/**
 * The picture as small as YouTube shows it, and what to fix in it. `measure` reads the canvas
 * (see ThumbnailStudioCanvas), again after each change to the project.
 */
function PictureCheckModal({ project, measure, onShowLayer, onFitInside, onClose }) {
  const dialogRef = useRef(null)
  const closeRef = useRef(null)
  const [result, setResult] = useState(null)

  useEffect(() => {
    // After the canvas has taken the project in.
    const frame = requestAnimationFrame(() => {
      const measured = measure()
      if (measured) setResult({ picture: measured.picture, findings: checkPicture({ canvas: project.canvas, ...measured }) })
    })
    return () => cancelAnimationFrame(frame)
  }, [project, measure])

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab') {
        const stops = [...(dialogRef.current?.querySelectorAll('button') ?? [])]
        const index = stops.indexOf(document.activeElement)
        e.preventDefault()
        stops[(Math.max(index, 0) + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [onClose])

  const isTall = project.canvas.height > project.canvas.width
  const words = (kind) => (kind === 'covered' && isTall ? t('check.coveredTall') : t(`check.${kind}`))

  return (
    <div className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="check-title"
        className="bg-surface-raised rounded-lg shadow-dialog w-full max-w-xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-line-subtle">
          <h2 id="check-title" className="text-md font-semibold text-ink">{t('check.title')}</h2>
          <button ref={closeRef} onClick={onClose} className="text-ink-secondary hover:text-ink rounded-sm px-1" aria-label={t('common.close')}>
            <Icon name="close" />
          </button>
        </div>
        {result && (
          <div className="overflow-y-auto p-4 flex flex-col sm:flex-row gap-4">
            <figure className="shrink-0" style={{ width: LISTED_WIDTH }}>
              <img src={result.picture} alt={t('check.picture')} className="w-full rounded-md" />
              <figcaption className="mt-1.5 text-xs text-ink-secondary">{t('check.size')}</figcaption>
            </figure>
            {/* Read out again when a fix has changed it. */}
            <div className="flex-1 min-w-0" aria-live="polite">
              {result.findings.length === 0 && <p className="text-sm text-ink">{t('check.fine')}</p>}
              <ul className="flex flex-col divide-y divide-line-subtle">
                {result.findings.map(({ kind, layerId }) => (
                  <li key={`${layerId}:${kind}`} className="py-2.5 first:pt-0">
                    <p className="text-sm font-medium text-ink truncate">{layerLabel(layerId, project)}</p>
                    <p className="text-sm text-ink-secondary">{words(kind)}</p>
                    <div className="mt-1.5 flex gap-2">
                      {kind === 'outside' && (
                        <button className="button-soft px-2.5 text-sm" {...commandProps('fitInside')} onClick={() => onFitInside(layerId)}>
                          {buttonText(t('cmd.fitInside'))}
                        </button>
                      )}
                      <button className="button-soft px-2.5 text-sm" onClick={() => onShowLayer(layerId)}>
                        {buttonText(t('check.show'))}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default PictureCheckModal
