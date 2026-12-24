import { useEffect, useRef } from 'react'
import Icon from '../Icon'
import { buttonText } from '../../modules/commands/buttonText'
import { t } from '../../i18n/i18n'

/** The Markdown the changelog uses inside a line: **bold**, `code` and [text](url). */
function ItemText({ text }) {
  return text.split(/(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/).map((part, index) => {
    if (index % 2 === 0) return part
    if (part.startsWith('**')) return <strong key={index} className="text-ink">{part.slice(2, -2)}</strong>
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    const [, label, url] = part.match(/^\[(.+)\]\((.+)\)$/)
    return (
      <a key={index} href={url} target="_blank" rel="noreferrer" className="text-accent-text underline">
        {label}
      </a>
    )
  })
}

/** A section's heading in the user's language; a rare one stays as the changelog has it. */
const groupTitle = (kind) =>
  ({ Added: t('whatsNew.added'), Changed: t('whatsNew.changed'), Fixed: t('whatsNew.fixed'), Removed: t('whatsNew.removed'), Security: t('whatsNew.security') })[kind] ?? kind

/** What's New: shipped changelog entries. Opens after an upgrade; always
 *  reachable from the toolbar. Esc or the Close button dismisses. */
function WhatsNewModal({ version, entries, onClose }) {
  const closeRef = useRef(null)
  const dialogRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab') {
        const stops = [...(dialogRef.current?.querySelectorAll('button, a[href]') ?? [])]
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

  return (
    <div
      ref={dialogRef}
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
              {entry.groups.filter((group) => group.items.length).map((group, index) => (
                <div key={index} className="mb-3 last:mb-0">
                  {group.kind && <h4 className="text-sm font-semibold text-ink mb-1">{groupTitle(group.kind)}</h4>}
                  <ul className="list-disc pl-5 space-y-1 text-md text-ink-secondary">
                    {group.items.map((item) => (
                      <li key={item}>
                        <ItemText text={item} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>
        <div className="px-5 py-3 border-t border-line-subtle flex justify-end">
          <button
            onClick={onClose}
            className="px-3 text-md font-medium rounded-sm bg-accent-fill hover:bg-accent-fill-hover text-on-accent transition-colors"
          >
            {buttonText(t('common.close'))}
          </button>
        </div>
      </div>
    </div>
  )
}

export default WhatsNewModal
