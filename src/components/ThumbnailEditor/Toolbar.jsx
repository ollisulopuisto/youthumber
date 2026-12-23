import { useState, useEffect } from 'react'
import { MAX_SPEAKERS, getLayoutsForCount } from '../../modules/thumbnail/layouts'
import { defaultRemoverRegistry } from '../../services/background-removal'
import { loadShowPresetsPersistent } from '../../modules/shows/showPreferences'
import Icon from '../Icon'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { t } from '../../i18n/i18n'

const TABS = [
  { id: 'setup', labelKey: 'toolbar.setup' },
  { id: 'faces', labelKey: 'toolbar.faces' },
  { id: 'edit', labelKey: 'toolbar.edit' },
  { id: 'export', labelKey: 'common.export' },
]

const SPEAKER_COUNTS = Array.from({ length: MAX_SPEAKERS }, (_, i) => i + 1)

function Toolbar({
  project,
  onUpdateProjectName,
  onSelectLayout,
  onApplyShowPreset,
  onOpenShows,
  onSaveProject,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  historyHead,
  historyTips,
  onGotoHistory,
  onOpenProjects,
  onImportVideo,
  onToggleOrientation,
  onExport,
  exportSettings,
  onChangeExportSettings,
  onOpenShortcuts,
  onOpenWhatsNew,
  onOpenPalette,
  onOpenSettings,
  onSetSpeakerCount,
  saveStatus = 'idle',
}) {
  const [activeRemoverId, setActiveRemoverId] = useState(() => {
    try {
      return defaultRemoverRegistry.getActive().id
    } catch {
      return 'imgly-wasm'
    }
  })
  const [availableRemovers] = useState(() => defaultRemoverRegistry.list())
  const [showPresets, setShowPresets] = useState([])
  const [coreMLStatus, setCoreMLStatus] = useState('checking')
  const [tab, setTab] = useState('setup')

  useEffect(() => {
    let isMounted = true
    loadShowPresetsPersistent().then((presets) => {
      if (isMounted) setShowPresets(presets)
    }).catch((err) => console.error('Failed to load show presets', err))
    const checkCoreML = async () => {
      try {
        const coreML =
          defaultRemoverRegistry.get('cached-coreml-local') ||
          defaultRemoverRegistry.get('coreml-local')
        if (coreML && typeof coreML.isAvailable === 'function') {
          const available = await coreML.isAvailable()
          if (!isMounted) return
          if (available) {
            setCoreMLStatus('online')
            // Auto-activate Core ML if active remover is currently default WASM
            const currentActive = defaultRemoverRegistry.getActive()
            if (currentActive?.id?.includes('imgly')) {
              defaultRemoverRegistry.setActive(coreML.id)
              setActiveRemoverId(coreML.id)
            }
          } else {
            setCoreMLStatus('offline')
          }
        } else {
          if (isMounted) setCoreMLStatus('offline')
        }
      } catch {
        if (isMounted) setCoreMLStatus('offline')
      }
    }

    checkCoreML()
    return () => {
      isMounted = false
    }
  }, [])

  const handleRemoverChange = (e) => {
    const newId = e.target.value
    setActiveRemoverId(newId)
    try {
      defaultRemoverRegistry.setActive(newId)
    } catch (err) {
      console.error(err)
    }
  }

  const speakerCount = project.speakers.length
  const layouts = getLayoutsForCount(speakerCount, project.canvas.height > project.canvas.width)
  const isPortrait = project.canvas.height > project.canvas.width
  const hdDimensions = isPortrait ? '720×1280' : '1280×720'
  const fullHdDimensions = isPortrait ? '1080×1920' : '1920×1080'

  const tabKeyDown = (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const index = TABS.findIndex((item) => item.id === tab)
    const next = TABS[(index + step + TABS.length) % TABS.length]
    setTab(next.id)
    document.getElementById(`toolbar-tab-${next.id}`)?.focus()
  }

  const labelClass = 'text-xs text-ink-secondary font-medium'
  const buttonClass = 'px-2.5 py-1 text-sm font-medium rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors'

  return (
    <header className="w-full bg-surface-panel border-b border-line-subtle px-4 py-2 flex flex-col gap-2 text-ink">
      {/* Row 1: always there. Name, the four steps, undo/redo/save and Export. */}
      <div className="controls-lg flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <img src="/icon.svg" alt="" className="w-9 h-9 -m-0.5" />
          <span className="font-semibold text-md hidden sm:inline text-ink">{t('menu.app')}</span>
        </div>

        <input
          type="text"
          value={project.name}
          onChange={(e) => onUpdateProjectName(e.target.value)}
          placeholder={t('toolbar.untitled')}
          aria-label={t('toolbar.projectName')}
          className="bg-surface-sunken hover:bg-surface-hover focus:bg-surface-sunken px-2.5 py-1 rounded-sm text-sm sm:text-md font-medium border border-line text-ink transition-colors w-36 sm:w-52"
        />

        <div role="tablist" aria-label={t('toolbar.steps')} className="flex rounded-sm border border-line overflow-hidden text-sm">
          {TABS.map((item) => (
            <button
              key={item.id}
              id={`toolbar-tab-${item.id}`}
              role="tab"
              type="button"
              aria-selected={tab === item.id}
              aria-controls="toolbar-step-panel"
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={tabKeyDown}
              className={`px-3 py-1 font-semibold transition-colors focus-visible:-outline-offset-2 ${
                tab === item.id ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink' : 'bg-surface-raised hover:bg-surface-hover text-ink-secondary'
              }`}
            >
              {buttonText(t(item.labelKey))}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="icon-button flex items-center justify-center rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong disabled:opacity-40 disabled:cursor-not-allowed"
            {...commandProps('undo')}
            aria-label={t('common.undo')}
          >
            <Icon name="undo" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="icon-button flex items-center justify-center rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong disabled:opacity-40 disabled:cursor-not-allowed"
            {...commandProps('redo')}
            aria-label={t('cmd.redo')}
          >
            <Icon name="redo" />
          </button>

          <button
            onClick={onSaveProject}
            disabled={saveStatus === 'saving'}
            className={buttonClass + ' disabled:opacity-60 disabled:cursor-not-allowed'}
            {...commandProps('save')}
          >
            {buttonText(saveStatus === 'saving' ? t('toolbar.saving') : saveStatus === 'saved' ? t('toolbar.saved') : t('common.save'))}
          </button>
          {/* Announce the save result to screen readers, matching the button label. */}
          <span role="status" aria-live="polite" className="sr-only">
            {saveStatus === 'saved' ? t('toolbar.savedStatus') : saveStatus === 'saving' ? t('toolbar.savingStatus') : ''}
          </span>

          <button
            onClick={onExport}
            {...commandProps('export')}
            className="px-3.5 py-1.5 text-sm font-semibold rounded-sm bg-accent-fill hover:bg-accent-fill-hover text-on-accent flex items-center gap-1.5"
          >
            <span>{buttonText(t('toolbar.exportSize', { size: exportSettings.resolution === 'fullhd' ? fullHdDimensions : hdDimensions }))}</span>
          </button>
        </div>
      </div>

      {/* Row 2: only the controls of the chosen step. */}
      <div
        id="toolbar-step-panel"
        role="tabpanel"
        aria-labelledby={`toolbar-tab-${tab}`}
        className="flex flex-wrap items-end gap-x-6 gap-y-2 border-t border-line-subtle pt-2 text-sm"
      >
        {tab === 'setup' && (
          <>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.speakers')}</span>
              <div className="flex items-center rounded-sm border border-line overflow-hidden text-sm" role="group" aria-label={t('toolbar.speakersGroup')}>
                {SPEAKER_COUNTS.map((n) => (
                  <button
                    key={n}
                    onClick={() => onSetSpeakerCount(n)}
                    aria-pressed={n === speakerCount}
                    title={t('toolbar.speakerCount', { count: n })}
                    className={`px-2.5 py-1 font-medium transition-colors focus-visible:-outline-offset-2 ${
                      n === speakerCount ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink' : 'bg-surface-raised hover:bg-surface-hover text-ink-secondary'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.show')}</span>
              <div className="flex items-center gap-1.5">
                <select
                  onChange={(e) => {
                    const show = showPresets.find((p) => p.id === e.target.value)
                    if (show) onApplyShowPreset(show)
                  }}
                  defaultValue=""
                  aria-label={t('toolbar.showPreset')}
                  className="bg-surface-sunken text-ink border border-line rounded-sm px-2 py-1 text-sm hover:bg-surface-hover"
                  title={t('toolbar.showPresetHint')}
                >
                  <option value="" disabled>
                    {t('toolbar.choosePreset')}
                  </option>
                  {showPresets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({t('toolbar.speakerCount', { count: s.speakerCount })})
                    </option>
                  ))}
                </select>
                <button
                  onClick={onOpenShows}
                  className="px-2 py-1 text-sm font-medium rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
                  title={t('toolbar.manageShowsHint')}
                >
                  {buttonText(t('toolbar.manageShows'))}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.layout')}</span>
              <select
                value={project.layoutId}
                onChange={(e) => {
                  const layout = layouts.find((l) => l.id === e.target.value)
                  if (layout) onSelectLayout(layout)
                }}
                className="bg-surface-sunken text-ink border border-line rounded-sm px-2 py-1 text-sm hover:bg-surface-hover"
                title={t('toolbar.layoutsFor', { count: speakerCount })}
                aria-label={t('toolbar.layout')}
              >
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.orientation')}</span>
              {/* Manual 9:16 <-> 16:9 flip; the pressed side is the current one. */}
              <div className="flex items-center rounded-sm border border-line overflow-hidden text-sm" role="group" aria-label={t('toolbar.orientation')}>
                {[
                  { portrait: false, label: '16:9' },
                  { portrait: true, label: '9:16' },
                ].map((o) => (
                  <button
                    key={o.label}
                    onClick={() => {
                      if (o.portrait !== isPortrait) onToggleOrientation()
                    }}
                    aria-pressed={o.portrait === isPortrait}
                    {...commandProps('toggleOrientation')}
                    className={`px-2.5 py-1 font-medium transition-colors focus-visible:-outline-offset-2 ${
                      o.portrait === isPortrait ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink' : 'bg-surface-raised hover:bg-surface-hover text-ink-secondary'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Backend Model / Remover Selector & Health Badge */}
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.removal')}</span>
              <div className="flex items-center gap-1.5">
                <select
                  value={activeRemoverId}
                  onChange={handleRemoverChange}
                  aria-label={t('toolbar.engine')}
                  className="bg-surface-sunken text-ink border border-line rounded-sm px-2 py-1 text-sm hover:bg-surface-hover tabular-nums"
                  title={t('toolbar.engine')}
                >
                  {availableRemovers.map((remover) => {
                    const isCoreML = remover.id.includes('coreml')
                    const key = !isCoreML || coreMLStatus === 'online' ? null : coreMLStatus === 'checking' ? 'toolbar.checking' : 'toolbar.unavailable'
                    return (
                      <option key={remover.id} value={remover.id}>
                        {key ? t(key, { name: remover.name }) : remover.name}
                      </option>
                    )
                  })}
                </select>
                {/* Shown only when it is not the usual engine. */}
                {coreMLStatus === 'offline' ? (
                  <div
                    className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-sm bg-surface-raised border border-line text-ink-secondary text-sm font-medium"
                    title={t('toolbar.softerHint')}
                  >
                    <span className="w-1.5 h-1.5 rounded-pill bg-ink-tertiary" />
                    <span>{t('toolbar.softer')}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}

        {tab === 'faces' && (
          <div className="flex flex-col gap-1">
            <span className={labelClass}>{t('toolbar.video')}</span>
            {/* Always rendered: the click, not render timing, decides whether the
                desktop app's video machinery is there and says so when it is not. */}
            <button
              onClick={onImportVideo}
              className={buttonClass}
              {...commandProps('importVideo')}
            >
              {buttonText(t('cmd.importVideo'))}
            </button>
          </div>
        )}

        {tab === 'edit' && (
          <>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.history')}</span>
              <select
                aria-label={t('toolbar.branches')}
                title={t('toolbar.branchesHint')}
                className="max-w-40 bg-surface-raised text-sm rounded-sm border border-line p-1"
                value={historyHead}
                onChange={(event) => onGotoHistory(event.target.value)}
              >
                {historyTips.map((node) => <option key={node.id} value={node.id}>{t(node.id === historyHead ? 'toolbar.branchCurrent' : 'toolbar.branchOther', { name: node.id ? t('history.edit', { n: node.id }) : t('history.start') })}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.project')}</span>
              <button
                onClick={onOpenProjects}
                className={buttonClass}
                {...commandProps('projects')}
              >
                {buttonText(t('toolbar.projects'))}
              </button>
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.help')}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={onOpenPalette}
                  className={buttonClass}
                  {...commandProps('palette')}
                >
                  {buttonText(t('palette.list'))}
                </button>
                <button onClick={onOpenWhatsNew} className={buttonClass} title={t('toolbar.whatsNewHint')}>
                  {buttonText(t('toolbar.whatsNew'))}
                </button>
                <button onClick={onOpenSettings} className={buttonClass} {...commandProps('settings')}>
                  {buttonText(t('cmd.settings'))}
                </button>
                <button
                  onClick={onOpenShortcuts}
                  className="icon-button text-md font-semibold rounded-sm bg-surface-panel hover:bg-surface-hover text-ink-secondary border border-line-strong"
                  {...commandProps('help')}
                  aria-label={t('cmd.help')}
                >
                  ?
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'export' && (
          <>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('toolbar.format')}</span>
              <select
                value={exportSettings.format}
                onChange={(e) => onChangeExportSettings({ format: e.target.value })}
                aria-label={t('toolbar.exportFormat')}
                className="bg-surface-sunken text-ink border border-line rounded-sm px-1.5 py-1 text-sm tabular-nums"
              >
                <option value="jpeg">JPG</option>
                <option value="png">PNG</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>{t('common.size')}</span>
              <select
                value={exportSettings.resolution}
                onChange={(e) => onChangeExportSettings({ resolution: e.target.value })}
                aria-label={t('toolbar.exportResolution')}
                className="bg-surface-sunken text-ink border border-line rounded-sm px-1.5 py-1 text-sm tabular-nums"
                title={t('toolbar.exportResolution')}
              >
                <option value="hd">{hdDimensions}</option>
                <option value="fullhd">{fullHdDimensions}</option>
              </select>
            </div>
          </>
        )}
      </div>
    </header>
  )
}

export default Toolbar
