import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, setLanguagePreference, t, useLanguage, useLanguagePreference } from '../i18n/i18n'
import { buttonText } from '../modules/commands/buttonText'
import { setDensity, useDensity } from '../services/density'
import Icon from './Icon'

/** One setting: the label in the right-aligned column, its control and a line of help beside it. */
function Row({ label, id, help, children }) {
  return (
    <div className="grid grid-cols-[var(--form-label-w)_minmax(0,1fr)] gap-x-4 items-start">
      <label id={`${id}-label`} htmlFor={id} className="text-right text-md text-ink-secondary pt-1.5">
        {label}
      </label>
      <div className="flex flex-col gap-1.5 items-start">
        {children}
        <p className="text-sm text-ink-tertiary max-w-md">{help}</p>
      </div>
    </div>
  )
}

function GeneralPane() {
  const preference = useLanguagePreference()
  return (
    <Row label={t('settings.language')} id="settings-language" help={t('settings.languageHelp')}>
      <select
        id="settings-language"
        value={preference}
        onChange={(e) => setLanguagePreference(e.target.value)}
        className="bg-surface-sunken text-ink border border-line rounded-sm px-2 text-md"
      >
        <option value="system">{t('settings.languageSystem')}</option>
        {LANGUAGES.map(({ id, name }) => (
          <option key={id} value={id} lang={id}>
            {name}
          </option>
        ))}
      </select>
    </Row>
  )
}

function AppearancePane() {
  const density = useDensity()
  return (
    <Row label={t('settings.density')} id="settings-density" help={t('settings.densityHelp')}>
      <div id="settings-density" role="radiogroup" aria-labelledby="settings-density-label" className="flex flex-col">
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
  { id: 'appearance', icon: 'eye', Pane: AppearancePane },
]

/** The app's settings: a view over the editor, a pane at a time. Changes apply at once; Esc goes back. */
function SettingsView({ onClose }) {
  useLanguage()
  const [paneId, setPaneId] = useState('general')
  const backRef = useRef(null)
  const { Pane } = PANES.find((pane) => pane.id === paneId)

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
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <section aria-label={t('settings.panes')} className="fixed inset-0 z-40 flex bg-surface-app text-ink">
      <nav aria-label={t('settings.panes')} className="w-56 shrink-0 bg-surface-panel border-r border-line-subtle p-(--pad-panel) flex flex-col gap-1">
        <button
          ref={backRef}
          onClick={onClose}
          aria-label={t('settings.back')}
          className="flex items-center gap-2 px-2 mb-3 rounded-sm text-md text-ink-secondary hover:bg-surface-hover hover:text-ink"
        >
          <span aria-hidden="true">‹</span>
          {buttonText(t('settings.back'))}
        </button>
        {PANES.map(({ id, icon }) => (
          <button
            key={id}
            onClick={() => setPaneId(id)}
            aria-current={id === paneId ? 'page' : undefined}
            className={`flex items-center gap-2 px-2 rounded-sm text-md text-left ${
              id === paneId ? 'bg-surface-active font-semibold text-ink' : 'text-ink-secondary hover:bg-surface-hover'
            }`}
          >
            <Icon name={icon} />
            {t(`settings.${id}`)}
          </button>
        ))}
      </nav>
      <div className="flex-1 overflow-y-auto p-8">
        <div className="max-w-2xl flex flex-col gap-6">
          <h1 className="text-lg font-semibold">{t(`settings.${paneId}`)}</h1>
          <Pane />
        </div>
      </div>
    </section>
  )
}

export default SettingsView
