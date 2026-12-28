import Select from './Select'
import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, setLanguagePreference, t, useLanguage, useLanguagePreference } from '../i18n/i18n'
import { buttonText } from '../modules/commands/buttonText'
import { setDensity, useDensity } from '../services/density'
import { isMacPlatform } from '../modules/shortcuts/shortcuts'
import { setTestVersions, testVersions } from '../services/updates'
import Icon from './Icon'

/** One setting on the grid of Selkeä's forms: its name in the right-aligned column, its control and
 *  a line of help beside it. Without `htmlFor` the name is for a group, which points at it. */
function Row({ label, id, htmlFor, help, children }) {
  const Name = htmlFor ? 'label' : 'span'
  return (
    <div className="grid grid-cols-[var(--form-label-w)_minmax(0,1fr)] gap-x-(--form-gap) gap-y-1.5 items-start max-[519px]:grid-cols-1">
      <Name
        id={`${id}-label`}
        htmlFor={htmlFor}
        className="text-right text-md text-ink-secondary pt-1.5 max-[519px]:text-left max-[519px]:pt-0"
      >
        {label}
      </Name>
      <div className="flex flex-col gap-1.5 items-start">
        {children}
        <p id={`${id}-help`} className="text-xs text-ink-tertiary max-w-md">
          {help}
        </p>
      </div>
    </div>
  )
}

/** Between two subjects in a pane. */
const Rule = () => <hr className="w-full border-0 border-t border-line-subtle" />

function GeneralPane() {
  const preference = useLanguagePreference()
  const [testing, setTesting] = useState(null)
  useEffect(() => void testVersions().then(setTesting), [])
  return (
    <>
      <Row
        label={t('settings.language')}
        id="settings-language"
        htmlFor="settings-language"
        help={t('settings.languageHelp')}
      >
        <Select
          id="settings-language"
          aria-describedby="settings-language-help"
          value={preference}
          onChange={(e) => setLanguagePreference(e.target.value)}
          className="text-md"
        >
          <option value="system">{t('settings.languageSystem')}</option>
          {LANGUAGES.map(({ id, name }) => (
            <option key={id} value={id} lang={id}>
              {name}
            </option>
          ))}
        </Select>
      </Row>
      {testing !== null && (
        <>
          <Rule />
          <Row label={t('settings.updates')} id="settings-updates" help={t('settings.testVersionsHelp')}>
            <div role="group" aria-labelledby="settings-updates-label">
              <label className="flex items-center gap-2 min-h-(--control-h) text-md text-ink">
                <input
                  type="checkbox"
                  aria-describedby="settings-updates-help"
                  checked={testing}
                  onChange={async (e) => setTesting(await setTestVersions(e.target.checked))}
                  className="accent-accent"
                />
                {t('settings.testVersions')}
              </label>
            </div>
          </Row>
        </>
      )}
    </>
  )
}

function AppearancePane() {
  const density = useDensity()
  return (
    <Row label={t('settings.density')} id="settings-density" help={t('settings.densityHelp')}>
      <div
        role="radiogroup"
        aria-labelledby="settings-density-label"
        aria-describedby="settings-density-help"
        className="flex flex-col"
      >
        {['comfortable', 'compact'].map((id) => (
          <label key={id} className="flex items-center gap-2 min-h-(--control-h) text-md text-ink">
            <input
              type="radio"
              name="density"
              value={id}
              checked={density === id}
              onChange={() => setDensity(id)}
              className="accent-accent"
            />
            {t(`settings.${id}`)}
          </label>
        ))}
      </div>
    </Row>
  )
}

const PANES = [
  { id: 'general', icon: 'settings', Pane: GeneralPane },
  { id: 'appearance', icon: 'sun', Pane: AppearancePane },
]
const PANE_KEY = 'settings-pane'

function rememberedPane() {
  const saved = localStorage.getItem(PANE_KEY)
  return PANES.some((pane) => pane.id === saved) ? saved : 'general'
}

/**
 * The app's settings (Selkeä, Settings): a view over the editor with a toolbar of panes, one pane
 * at a time. Changes apply at once; Esc goes back. It opens on the pane it was left on.
 */
function SettingsView({ onClose }) {
  useLanguage()
  const [paneId, setPaneId] = useState(rememberedPane)
  const backRef = useRef(null)
  const { Pane } = PANES.find((pane) => pane.id === paneId)

  useEffect(() => localStorage.setItem(PANE_KEY, paneId), [paneId])

  useEffect(() => {
    const opener = document.activeElement
    backRef.current?.focus()
    return () => {
      // After this, not in it: the editor is still inert while the view goes away.
      setTimeout(() => opener instanceof HTMLElement && opener.focus())
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
      // ⌘1, ⌘2: a pane by its position.
      const pane = (isMacPlatform() ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey && PANES[Number(e.key) - 1]
      if (pane) {
        e.preventDefault()
        setPaneId(pane.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const onTabKey = (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const index = PANES.findIndex((pane) => pane.id === paneId)
    const next = PANES[(index + step + PANES.length) % PANES.length].id
    setPaneId(next)
    document.getElementById(`settings-tab-${next}`)?.focus()
  }

  return (
    <section aria-label={t('settings.panes')} className="fixed inset-0 z-40 flex flex-col bg-surface-panel text-ink">
      <header className="shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-4 bg-surface-raised border-b border-line-subtle px-(--pad-panel) py-2">
        <button
          ref={backRef}
          onClick={onClose}
          aria-label={t('settings.back')}
          className="justify-self-start flex items-center gap-2 px-2 rounded-sm text-md text-ink-secondary hover:bg-surface-hover hover:text-ink"
        >
          <span aria-hidden="true">‹</span>
          {buttonText(t('settings.back'))}
        </button>
        <div role="tablist" aria-label={t('settings.panes')} onKeyDown={onTabKey} className="flex gap-1">
          {PANES.map(({ id, icon }) => (
            <button
              key={id}
              id={`settings-tab-${id}`}
              role="tab"
              aria-selected={id === paneId}
              aria-controls="settings-pane"
              tabIndex={id === paneId ? 0 : -1}
              onClick={() => setPaneId(id)}
              className={`min-w-20 px-2 py-1.5 rounded-sm flex flex-col items-center gap-1 text-xs ${
                id === paneId ? 'bg-surface-active text-ink' : 'text-ink-secondary hover:bg-surface-hover'
              }`}
            >
              <span className={id === paneId ? 'text-accent' : undefined}>
                <Icon name={icon} size={26} />
              </span>
              {t(`settings.${id}`)}
            </button>
          ))}
        </div>
      </header>
      <div id="settings-pane" role="tabpanel" aria-labelledby={`settings-tab-${paneId}`} className="flex-1 overflow-y-auto p-8">
        <div className="w-full max-w-[660px] mx-auto flex flex-col gap-4">
          <h1 className="text-lg font-semibold">{t(`settings.${paneId}`)}</h1>
          <Pane />
        </div>
      </div>
    </section>
  )
}

export default SettingsView
