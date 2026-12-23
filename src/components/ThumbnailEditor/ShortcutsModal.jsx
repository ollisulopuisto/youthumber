import { useEffect, useRef } from 'react'
import Icon from '../Icon'
import { SHORTCUTS, SHORTCUT_GROUPS, bindingKeys, isMacPlatform } from '../../modules/shortcuts/shortcuts'
import { commandForShortcut } from '../../modules/commands/commands'
import Kbd from './Kbd'
import { t } from '../../i18n/i18n'

/** Every keyboard shortcut, grouped. Opens with ? or the toolbar's keyboard button; Esc closes. */
function ShortcutsModal({ onClose }) {
  const closeRef = useRef(null)
  const mac = isMacPlatform()

  useEffect(() => {
    // Hand focus back to whatever opened the sheet.
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab') {
        // The close button is the only stop; keep focus in the dialog.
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
      aria-labelledby="shortcuts-title"
    >
      <div
        className="bg-surface-raised rounded-lg shadow-dialog w-full max-w-xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-line-subtle">
          <h2 id="shortcuts-title" className="text-md font-semibold text-ink">
            {t('cmd.help')}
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
        <div className="overflow-y-auto p-4 flex flex-col gap-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group}>
              <h3 className="text-xs font-semibold text-ink-tertiary mb-1.5">{t(`shortcuts.group.${group}`)}</h3>
              <dl className="flex flex-col">
                {SHORTCUTS.filter((s) => s.group === group).map((shortcut) => (
                  <div
                    key={shortcut.id}
                    className="flex items-center justify-between gap-3 py-1.5 border-b border-line-subtle last:border-b-0"
                  >
                    <dt className="text-sm text-ink">
                      {shortcut.label}
                      <span className="block text-xs text-ink-secondary">{commandForShortcut(shortcut.id)?.hint}</span>
                    </dt>
                    <dd className="flex items-center gap-1.5 shrink-0">
                      {shortcut.bindings.map((binding, i) => (
                        <span key={i} className="flex items-center gap-1">
                          {i > 0 && <span className="text-xs text-ink-tertiary">{t('common.or')}</span>}
                          {bindingKeys(binding, mac).map((key) => (
                            <Kbd key={key}>{key}</Kbd>
                          ))}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="px-4 py-2.5 border-t border-line-subtle text-sm text-ink-tertiary">
          {t('shortcuts.helpBefore')} <Kbd>?</Kbd> {t('shortcuts.helpAfter')}.
        </p>
      </div>
    </div>
  )
}

export default ShortcutsModal
