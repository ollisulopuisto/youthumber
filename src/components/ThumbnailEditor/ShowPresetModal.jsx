import { useState, useEffect, useRef } from 'react'
import Icon from '../Icon'
import { showError, showToast } from '../../services/toasts'
import {
  loadShowPresetsPersistent,
  saveShowPresetPersistent,
  deleteShowPresetPersistent,
  createShowPresetFromProject,
} from '../../modules/shows/showPreferences'
import { buttonText } from '../../modules/commands/buttonText'
import { t } from '../../i18n/i18n'

function ShowPresetModal({ currentProject, onApplyShow, onClose }) {
  const [presets, setPresets] = useState([])
  const [newShowName, setNewShowName] = useState('')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [saveError, setSaveError] = useState('')
  const closeRef = useRef(null)

  const refreshList = async () => {
    try {
      setPresets(await loadShowPresetsPersistent())
    } catch (err) {
      setSaveError(t('shows.loadFailed', { error: err.message }))
    }
  }

  useEffect(() => {
    let active = true
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    loadShowPresetsPersistent()
      .then((items) => { if (active) setPresets(items) })
      .catch((err) => { if (active) setSaveError(t('shows.loadFailed', { error: err.message })) })
    return () => {
      active = false
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [onClose])

  const handleApply = (preset) => {
    onApplyShow(preset)
    onClose()
  }

  /** The Undo button of a message: writes `preset` back as it was. */
  const bringBack = (preset) => ({
    action: {
      label: t('common.undo'),
      run: () =>
        saveShowPresetPersistent(preset)
          .then(refreshList)
          .catch((err) => showError(t('projects.restoreFailed', { name: preset.name, error: err.message }))),
    },
  })

  const handleDelete = async (e, item) => {
    e.stopPropagation()
    try {
      await deleteShowPresetPersistent(item.id)
      showToast(t('common.deleted', { name: item.name }), bringBack(item))
      await refreshList()
    } catch (err) {
      setSaveError(t('shows.deleteFailed', { error: err.message }))
    }
  }

  const handleSaveCurrentAsShow = async (e) => {
    e.preventDefault()
    if (!newShowName.trim()) return

    const newPreset = createShowPresetFromProject(newShowName.trim(), currentProject)
    setSaveError('')
    try {
      await saveShowPresetPersistent(newPreset)
      setNewShowName('')
      setShowSaveDialog(false)
      await refreshList()
    } catch (err) {
      setSaveError(t('shows.saveFailed', { error: err.message }))
    }
  }

  const handleUpdateShow = async (e, item) => {
    e.stopPropagation()

    const updatedPreset = {
      ...createShowPresetFromProject(item.name, currentProject),
      id: item.id,
      createdAt: item.createdAt,
    }
    setSaveError('')
    try {
      await saveShowPresetPersistent(updatedPreset)
      await refreshList()
      showToast(t('shows.replaced', { name: item.name }), bringBack(item))
    } catch (err) {
      setSaveError(t('shows.updateFailed', { error: err.message }))
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('shows.title')}
    >
      <div
        className="bg-surface-raised rounded-lg w-full max-w-lg p-5 shadow-dialog flex flex-col gap-4 text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line-subtle pb-3">
          <div className="flex items-center gap-2">
            
            <div>
              <h2 className="text-lg font-semibold text-ink">{t('shows.title')}</h2>
              <p className="text-sm text-ink-secondary">
                {t('shows.help')}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            className="text-ink-secondary hover:text-ink text-md font-semibold icon-button flex items-center justify-center rounded-sm hover:bg-surface-hover"
            aria-label={t('common.close')}
          >
            <Icon name="close" />
          </button>
        </div>

        {saveError && <p role="alert" className="text-sm text-danger-text">{saveError}</p>}

        {/* Save Current Configuration Button */}
        {!showSaveDialog ? (
          <button
            onClick={() => setShowSaveDialog(true)}
            className="w-full py-2 px-3 rounded-sm bg-accent-fill hover:bg-accent-fill-hover text-on-accent font-semibold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <span>{buttonText(t('shows.saveNew'))}</span>
          </button>
        ) : (
          <form
            onSubmit={handleSaveCurrentAsShow}
            className="p-3 bg-surface-raised rounded-md border border-line flex flex-col gap-2"
          >
            <label className="text-sm font-semibold text-ink">{t('shows.name')}</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newShowName}
                onChange={(e) => setNewShowName(e.target.value)}
                placeholder={t('shows.namePlaceholder')}
                autoFocus
                className="flex-1 bg-surface-sunken border border-line rounded-sm px-2.5 py-1.5 text-sm text-ink"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-accent-fill hover:bg-accent-fill-hover text-on-accent font-semibold text-sm rounded-sm transition-colors"
              >
                {buttonText(t('common.save'))}
              </button>
              <button
                type="button"
                onClick={() => setShowSaveDialog(false)}
                className="px-2.5 py-1.5 bg-surface-active hover:bg-surface-active text-ink-secondary text-sm rounded-sm transition-colors"
              >
                {buttonText(t('common.cancel'))}
              </button>
            </div>
          </form>
        )}

        {/* Preset List */}
        <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto">
          {presets.map((item) => (
            <div
              key={item.id}
              onClick={() => handleApply(item)}
              className="flex items-center justify-between p-3 rounded-md border border-line-subtle bg-surface-raised hover:bg-surface-hover hover:border-line cursor-pointer transition-colors group"
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-md text-ink transition-colors">
                    {item.name}
                  </span>
                  <span className="text-xs px-1.5 py-0.5 rounded-sm bg-surface-raised text-ink-secondary tabular-nums border border-line">
                    {item.speakerCount} {item.speakerCount === 1 ? 'speaker' : 'speakers'}
                  </span>
                </div>

                {/* Preferences badge overview */}
                <div className="flex items-center gap-2 text-sm text-ink-secondary tabular-nums">
                  <span className="flex items-center gap-1">
                    <span
                      className="w-3 h-3 rounded-pill border border-line-strong"
                      style={{ backgroundColor: item.background.color }}
                    />
                    <span>{t('common.background')}</span>
                  </span>
                  <span>•</span>
                  <span>
                    {t('common.font')}: <strong className="text-ink">{item.text.fontFamily}</strong>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <span
                      className="w-3 h-3 rounded-pill border border-line-strong"
                      style={{ backgroundColor: item.text.fillColor }}
                    />
                    <span>{t('common.text')}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => handleApply(item)}
                  className="px-2.5 py-1 text-sm font-semibold rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
                >
                  {buttonText(t('shows.apply'))}
                </button>

                {!item.id.startsWith('preset_') && (
                  <button
                    onClick={(e) => handleUpdateShow(e, item)}
                    className="px-2.5 py-1 text-sm font-medium rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
                    title={t('shows.updateHint')}
                  >
                    {buttonText(t('shows.update'))}
                  </button>
                )}

                {!item.id.startsWith('preset_') && (
                  <button
                    onClick={(e) => handleDelete(e, item)}
                    className="icon-button flex items-center justify-center text-sm text-danger-text hover:bg-danger-subtle rounded-sm transition-colors"
                    title={t('shows.delete')}
                    aria-label={t('common.deleteNamed', { name: item.name })}
                  >
                    <Icon name="trash" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default ShowPresetModal
