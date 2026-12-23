import { useEffect, useRef } from 'react'
import Icon from '../Icon'
import { buttonText } from '../../modules/commands/buttonText'
import { t } from '../../i18n/i18n'

/** Changelog bullets lead with `**Lead.**` markdown bold; render it as bold. */
function ItemText({ text }) {
  const match = text.match(/^\*\*(.+?)\*\*\s*(.*)$/)
  if (!match) return text
  return (
    <>
      <strong className="text-ink">{match[1]}</strong> {match[2]}
    </>
  )
}

/** What's New: shipped changelog entries. Opens after an upgrade; always
 *  reachable from the toolbar. Esc or the Close button dismisses. */
function WhatsNewModal({ version, entries, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab') {
        e.preventDefault()
        closeRef.current?.focus()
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
      aria-labelledby="whatsnew-title"
    >
      <div
        className="bg-surface-raised rounded-lg shadow-dialog w-full max-w-lg max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-line-subtle">
          <h2 id="whatsnew-title" className="text-lg font-semibold text-ink">
            {t('whatsNew.title')} {version}
          </h2>
          <button
            ref={closeRef}
            onClick={onClose}
            className="text-ink-secondary hover:text-ink text-md rounded-sm px-1"
            aria-label={t('common.close')}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="px-5 py-3 overflow-y-auto flex-1 min-h-0">
          {entries.map((entry) => (
            <section key={entry.version} className="mb-4 last:mb-0">
              <h3 className="text-md font-semibold text-ink mb-1.5">
                v{entry.version}
                {entry.date ? ` - ${entry.date}` : ''}
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-md text-ink-secondary">
                {entry.items.map((item) => (
                  <li key={item}>
                    <ItemText text={item} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="px-5 py-3 border-t border-line-subtle flex justify-end">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-md font-medium rounded-sm bg-accent-fill hover:bg-accent-fill-hover text-on-accent transition-colors"
          >
            {buttonText(t('common.close'))}
          </button>
        </div>
      </div>
    </div>
  )
}

export default WhatsNewModal
