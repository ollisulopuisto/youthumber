import { useState, useEffect, useRef } from 'react'
import {
  loadShowPresetsPersistent,
  saveShowPresetPersistent,
  deleteShowPresetPersistent,
  createShowPresetFromProject,
} from '../../modules/shows/showPreferences'

function ShowPresetModal({ currentProject, onApplyShow, onClose }) {
  const [presets, setPresets] = useState([])
  const [newShowName, setNewShowName] = useState('')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const closeRef = useRef(null)

  const refreshList = async () => {
    try {
      setPresets(await loadShowPresetsPersistent())
    } catch (err) {
      setSaveError(`Could not load show presets: ${err.message}`)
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
      .catch((err) => { if (active) setSaveError(`Could not load show presets: ${err.message}`) })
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

  const handleDelete = (e, id) => {
    e.stopPropagation()
    if (confirm('Delete this show preset?')) {
      deleteShowPresetPersistent(id)
        .then(refreshList)
        .catch((err) => setSaveError(`Could not delete show preset: ${err.message}`))
    }
  }

  const handleSaveCurrentAsShow = async (e) => {
    e.preventDefault()
    if (!newShowName.trim()) return

    const newPreset = createShowPresetFromProject(newShowName.trim(), currentProject)
    setSaveError('')
    setSaveMessage('')
    try {
      await saveShowPresetPersistent(newPreset)
      setNewShowName('')
      setShowSaveDialog(false)
      await refreshList()
    } catch (err) {
      setSaveError(`Could not save show preset: ${err.message}`)
    }
  }

  const handleUpdateShow = async (e, item) => {
    e.stopPropagation()
    if (!confirm(`Replace the saved style for “${item.name}” with the current style?`)) return

    const updatedPreset = {
      ...createShowPresetFromProject(item.name, currentProject),
      id: item.id,
      createdAt: item.createdAt,
    }
    setSaveError('')
    setSaveMessage('')
    try {
      await saveShowPresetPersistent(updatedPreset)
      await refreshList()
      setSaveMessage(`“${item.name}” updated from the current style.`)
    } catch (err) {
      setSaveError(`Could not update show preset: ${err.message}`)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Show preferences"
    >
      <div
        className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg p-5 shadow-2xl flex flex-col gap-4 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">📺</span>
            <div>
              <h2 className="text-base font-bold text-gray-100">Per-Show Saved Preferences</h2>
              <p className="text-[12px] text-gray-400">
                Presets for recurring shows: speaker count, background, headline, extra texts and logos with their words and places
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            className="text-gray-400 hover:text-white text-sm font-bold w-6 h-6 flex items-center justify-center rounded hover:bg-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {saveError && <p role="alert" className="text-xs text-red-300">{saveError}</p>}
        {saveMessage && <p role="status" className="text-xs text-emerald-300">{saveMessage}</p>}

        {/* Save Current Configuration Button */}
        {!showSaveDialog ? (
          <button
            onClick={() => setShowSaveDialog(true)}
            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-accent-600 to-red-600 hover:from-accent-500 hover:to-red-500 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
          >
            <span>💾 Save Current Style as New Show Preset</span>
          </button>
        ) : (
          <form
            onSubmit={handleSaveCurrentAsShow}
            className="p-3 bg-gray-800/80 rounded-xl border border-gray-700 flex flex-col gap-2"
          >
            <label className="text-xs font-semibold text-gray-200">Show Name:</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newShowName}
                onChange={(e) => setNewShowName(e.target.value)}
                placeholder="e.g., Weekly Tech Breakdown"
                autoFocus
                className="flex-1 bg-gray-950 border border-gray-700 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-accent-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-accent-500 hover:bg-accent-400 text-gray-950 font-bold text-xs rounded transition-colors"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowSaveDialog(false)}
                className="px-2.5 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-xs rounded transition-colors"
              >
                Cancel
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
              className="flex items-center justify-between p-3 rounded-xl border border-gray-800 bg-gray-800/40 hover:bg-gray-800 hover:border-gray-700 cursor-pointer transition-all group"
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-gray-100 group-hover:text-accent-400 transition-colors">
                    {item.name}
                  </span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 tabular-nums border border-gray-700">
                    {item.speakerCount} {item.speakerCount === 1 ? 'Speaker' : 'Speakers'}
                  </span>
                </div>

                {/* Preferences badge overview */}
                <div className="flex items-center gap-2 text-[12px] text-gray-400 tabular-nums">
                  <span className="flex items-center gap-1">
                    <span
                      className="w-3 h-3 rounded-full border border-gray-600"
                      style={{ backgroundColor: item.background.color }}
                    />
                    <span>Bg</span>
                  </span>
                  <span>•</span>
                  <span>
                    Font: <strong className="text-gray-200">{item.text.fontFamily}</strong>
                  </span>
                  <span>•</span>
                  <span style={{ color: item.text.fillColor }}>Aa Color</span>
                </div>
              </div>

              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => handleApply(item)}
                  className="px-2.5 py-1 text-xs font-semibold bg-gray-700 hover:bg-gray-600 rounded text-gray-200 transition-colors"
                >
                  Apply
                </button>

                {!item.id.startsWith('preset_') && (
                  <button
                    onClick={(e) => handleUpdateShow(e, item)}
                    className="px-2.5 py-1 text-xs font-semibold bg-accent-700/60 hover:bg-accent-600 rounded text-accent-100 transition-colors"
                    title="Replace this preset with the current style"
                  >
                    Update
                  </button>
                )}

                {!item.id.startsWith('preset_') && (
                  <button
                    onClick={(e) => handleDelete(e, item.id)}
                    className="w-7 h-7 flex items-center justify-center text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
                    title="Delete Show Preset"
                    aria-label={`Delete ${item.name}`}
                  >
                    🗑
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
