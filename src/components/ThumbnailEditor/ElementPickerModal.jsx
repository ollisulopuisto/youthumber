import { useEffect, useRef } from 'react'
import Icon from '../Icon'
import { elementsByCategory } from '../../data/elements'
import ElementPreview from './ElementPreview'
import { t } from '../../i18n/i18n'

const FIT_HINTS = {
  behind: 'picker.behind',
  around: 'picker.around',
  under: 'picker.under',
  corner: 'picker.corner',
  side: 'picker.end',
  sideLeft: 'picker.points',
}

/** The element library, by category. Picking one adds it, fitted to the headline where it can be. */
function ElementPickerModal({ onPick, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('picker.title')}
    >
      <div
        className="bg-surface-raised rounded-lg shadow-dialog w-full max-w-3xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-line-subtle">
          <h2 className="text-md font-semibold text-ink">{t('picker.title')}</h2>
          <button
            ref={closeRef}
            onClick={onClose}
            className="text-ink-secondary hover:text-ink text-md rounded-sm px-1"
            aria-label={t('common.close')}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 flex flex-col gap-4">
          {elementsByCategory().map((category) => (
            <section key={category.id}>
              <h3 className="text-xs font-semibold text-ink-tertiary mb-2">{category.name}</h3>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {category.elements.map((element) => (
                  <button
                    key={element.id}
                    onClick={() => onPick(element.id)}
                    title={element.fit ? `${element.name}: ${t(FIT_HINTS[element.fit.mode])}` : element.name}
                    className="flex flex-col items-center gap-1 p-2 rounded-sm bg-surface-panel hover:bg-surface-hover border border-line-strong hover:border-accent/55 transition-colors"
                  >
                    <div
                      className="w-full h-14 flex items-center justify-center rounded-sm"
                      style={{ background: 'repeating-conic-gradient(var(--preview-check-a) 0% 25%, var(--preview-check-b) 0% 50%) 50% / 12px 12px' }}
                    >
                      <ElementPreview elementId={element.id} className="max-w-[90%] max-h-[90%]" />
                    </div>
                    <span className="text-xs text-ink-secondary leading-tight text-center">{element.name}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

export default ElementPickerModal
