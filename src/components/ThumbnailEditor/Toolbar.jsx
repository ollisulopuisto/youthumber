import { useState, useEffect } from 'react'
import { MAX_SPEAKERS, getLayoutsForCount } from '../../modules/thumbnail/layouts'
import { defaultRemoverRegistry } from '../../services/background-removal'
import { loadShowPresetsPersistent } from '../../modules/shows/showPreferences'
import Icon from '../Icon'
import { ariaKeyShortcuts, shortcutTitle } from '../../modules/shortcuts/shortcuts'

const TABS = [
  { id: 'setup', label: 'Setup' },
  { id: 'faces', label: 'Faces' },
  { id: 'edit', label: 'Edit' },
  { id: 'export', label: 'Export' },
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
    const index = TABS.findIndex((t) => t.id === tab)
    const next = TABS[(index + step + TABS.length) % TABS.length]
    setTab(next.id)
    document.getElementById(`toolbar-tab-${next.id}`)?.focus()
  }

  const labelClass = 'text-xs text-ink-secondary font-medium'
  const buttonClass = 'px-2.5 py-1 text-sm font-medium rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors'

  return (
    <header className="w-full bg-surface-panel border-b border-line-subtle px-4 py-2 flex flex-col gap-2 text-ink">
      {/* Row 1: always there. Name, the four steps, undo/redo/save and Export. */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <img src="/icon.svg" alt="" className="w-9 h-9 -m-0.5" />
          <span className="font-semibold text-md hidden sm:inline text-ink">YouThumber</span>
        </div>

        <input
          type="text"
          value={project.name}
          onChange={(e) => onUpdateProjectName(e.target.value)}
          placeholder="Untitled project"
          aria-label="Project name"
          className="bg-surface-sunken hover:bg-surface-hover focus:bg-surface-sunken px-2.5 py-1 rounded-sm text-sm sm:text-md font-medium border border-line text-ink transition-colors w-36 sm:w-52"
        />

        <div role="tablist" aria-label="Steps" className="flex rounded-sm border border-line overflow-hidden text-sm">
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`toolbar-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              aria-controls="toolbar-step-panel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={tabKeyDown}
              className={`px-3 py-1 font-semibold transition-colors focus-visible:-outline-offset-2 ${
                tab === t.id ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink' : 'bg-surface-raised hover:bg-surface-hover text-ink-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="w-7 h-7 flex items-center justify-center rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong disabled:opacity-40 disabled:cursor-not-allowed"
            title={shortcutTitle('undo')}
            aria-label="Undo"
            aria-keyshortcuts={ariaKeyShortcuts('undo')}
          >
            <Icon name="undo" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="w-7 h-7 flex items-center justify-center rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong disabled:opacity-40 disabled:cursor-not-allowed"
            title={shortcutTitle('redo')}
            aria-label="Redo"
            aria-keyshortcuts={ariaKeyShortcuts('redo')}
          >
            <Icon name="redo" />
          </button>

          <button
            onClick={onSaveProject}
            disabled={saveStatus === 'saving'}
            className={buttonClass + ' disabled:opacity-60 disabled:cursor-not-allowed'}
            title={shortcutTitle('save', 'Save to local storage')}
            aria-keyshortcuts={ariaKeyShortcuts('save')}
          >
            {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved ✓' : 'Save'}
          </button>
          {/* Announce the save result to screen readers, matching the button label. */}
          <span role="status" aria-live="polite" className="sr-only">
            {saveStatus === 'saved' ? 'Project saved' : saveStatus === 'saving' ? 'Saving project' : ''}
          </span>

          <button
            onClick={onExport}
            title={shortcutTitle('export')}
            aria-keyshortcuts={ariaKeyShortcuts('export')}
            className="px-3.5 py-1.5 text-sm font-semibold rounded-sm bg-accent-fill hover:bg-accent-fill-hover text-on-accent flex items-center gap-1.5"
          >
            <span>Export {exportSettings.resolution === 'fullhd' ? fullHdDimensions : hdDimensions}</span>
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
              <span className={labelClass}>Speakers</span>
              <div className="flex items-center rounded-sm border border-line overflow-hidden text-sm" role="group" aria-label="Number of speakers">
                {SPEAKER_COUNTS.map((n) => (
                  <button
                    key={n}
                    onClick={() => onSetSpeakerCount(n)}
                    aria-pressed={n === speakerCount}
                    title={`${n} speaker${n === 1 ? '' : 's'}`}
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
              <span className={labelClass}>Show</span>
              <div className="flex items-center gap-1.5">
                <select
                  onChange={(e) => {
                    const show = showPresets.find((p) => p.id === e.target.value)
                    if (show) onApplyShowPreset(show)
                  }}
                  defaultValue=""
                  aria-label="Show preset"
                  className="bg-surface-sunken text-ink border border-line rounded-sm px-2 py-1 text-sm hover:bg-surface-hover"
                  title="Load saved show styling and layout preferences"
                >
                  <option value="" disabled>
                    Choose a show preset…
                  </option>
                  {showPresets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.speakerCount}P)
                    </option>
                  ))}
                </select>
                <button
                  onClick={onOpenShows}
                  className="px-2 py-1 text-sm font-medium rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
                  title="Manage saved show preferences"
                >
                  Manage shows…
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className={labelClass}>Layout</span>
              <select
                value={project.layoutId}
                onChange={(e) => {
                  const layout = layouts.find((l) => l.id === e.target.value)
                  if (layout) onSelectLayout(layout)
                }}
                className="bg-surface-sunken text-ink border border-line rounded-sm px-2 py-1 text-sm hover:bg-surface-hover"
                title={`Layouts for ${speakerCount} speaker${speakerCount === 1 ? '' : 's'}`}
                aria-label="Layout"
              >
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <span className={labelClass}>Orientation</span>
              {/* Manual 9:16 <-> 16:9 flip; the pressed side is the current one. */}
              <div className="flex items-center rounded-sm border border-line overflow-hidden text-sm" role="group" aria-label="Orientation">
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
                    title={
                      o.portrait === isPortrait
                        ? `Current format ${o.label}`
                        : `Switch to ${o.portrait ? 'portrait 9:16' : 'landscape 16:9'} - speaker positions reset to the layout preset`
                    }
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
              <span className={labelClass}>Background removal</span>
              <div className="flex items-center gap-1.5">
                <select
                  value={activeRemoverId}
                  onChange={handleRemoverChange}
                  aria-label="Background removal engine"
                  className="bg-surface-sunken text-ink border border-line rounded-sm px-2 py-1 text-sm hover:bg-surface-hover tabular-nums"
                  title="Select local background removal engine"
                >
                  {availableRemovers.map((remover) => {
                    const isCoreML = remover.id.includes('coreml')
                    const statusTag = isCoreML
                      ? coreMLStatus === 'checking'
                        ? ' (checking…)'
                        : coreMLStatus === 'online'
                          ? ''
                          : ' (not available)'
                      : ''
                    return (
                      <option key={remover.id} value={remover.id}>
                        {remover.name}
                        {statusTag}
                      </option>
                    )
                  })}
                </select>
                {/* Shown only when it is not the usual engine. */}
                {coreMLStatus === 'offline' ? (
                  <div
                    className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-sm bg-surface-raised border border-line text-ink-secondary text-sm font-medium"
                    title="This Mac’s own engine did not answer. The built-in one is used instead: slower, and with softer edges."
                  >
                    <span className="w-1.5 h-1.5 rounded-pill bg-ink-tertiary" />
                    <span>Softer edges</span>
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}

        {tab === 'faces' && (
          <div className="flex flex-col gap-1">
            <span className={labelClass}>Video</span>
            {/* Always rendered: the click, not render timing, decides whether the
                desktop app's video machinery is there and says so when it is not. */}
            <button
              onClick={onImportVideo}
              className={buttonClass}
              title="Scan a video and pick frames for the speakers"
            >
              Import video…
            </button>
          </div>
        )}

        {tab === 'edit' && (
          <>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>History</span>
              <select
                aria-label="Undo branches"
                title="Session history: choose an alternate branch, then undo to earlier edits. History ends when this app closes. No automatic pruning; images can use significant memory."
                className="max-w-40 bg-surface-raised text-sm rounded-sm border border-line p-1"
                value={historyHead}
                onChange={(event) => onGotoHistory(event.target.value)}
              >
                {historyTips.map((node) => <option key={node.id} value={node.id}>{node.label}{node.id === historyHead ? ' (current)' : ' (branch)'}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>Project</span>
              <button
                onClick={onOpenProjects}
                className={buttonClass}
                title={shortcutTitle('projects', 'Open projects')}
                aria-keyshortcuts={ariaKeyShortcuts('projects')}
              >
                Projects…
              </button>
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>Help</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={onOpenPalette}
                  className={buttonClass}
                  title={shortcutTitle('palette', 'Find a command')}
                  aria-keyshortcuts={ariaKeyShortcuts('palette')}
                >
                  Commands
                </button>
                <button onClick={onOpenWhatsNew} className={buttonClass} title="What changed in this version">
                  What&apos;s new
                </button>
                <button
                  onClick={onOpenShortcuts}
                  className="w-7 h-7 text-md font-semibold rounded-sm bg-surface-panel hover:bg-surface-hover text-ink-secondary border border-line-strong"
                  title={shortcutTitle('help', 'Keyboard shortcuts')}
                  aria-label="Keyboard shortcuts"
                  aria-keyshortcuts={ariaKeyShortcuts('help')}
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
              <span className={labelClass}>Format</span>
              <select
                value={exportSettings.format}
                onChange={(e) => onChangeExportSettings({ format: e.target.value })}
                aria-label="Export format"
                className="bg-surface-sunken text-ink border border-line rounded-sm px-1.5 py-1 text-sm tabular-nums"
              >
                <option value="jpeg">JPG</option>
                <option value="png">PNG</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelClass}>Size</span>
              <select
                value={exportSettings.resolution}
                onChange={(e) => onChangeExportSettings({ resolution: e.target.value })}
                aria-label="Export resolution"
                className="bg-surface-sunken text-ink border border-line rounded-sm px-1.5 py-1 text-sm tabular-nums"
                title="Export resolution"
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
