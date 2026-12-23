import { useState, useEffect, useRef } from 'react'
import Icon from '../Icon'
import { showError, showToast } from '../../services/toasts'
import {
  listStoredProjects,
  loadProjectFromStorage,
  deleteStoredProject,
  saveProjectToStorage,
  exportProjectToJSON,
  importProjectFromJSON,
} from '../../modules/thumbnail/thumbnailStorage'
import { describeSaveError } from '../../modules/thumbnail/newProject'
import { buttonText } from '../../modules/commands/buttonText'
import { language, t } from '../../i18n/i18n'

function ProjectGalleryModal({ currentProjectId, onLoadProject, onClose }) {
  const [projects, setProjects] = useState([])
  const fileInputRef = useRef(null)
  const closeRef = useRef(null)

  const refreshList = async () => {
    setProjects(await listStoredProjects())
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
    listStoredProjects().then((items) => { if (active) setProjects(items) })
    return () => {
      active = false
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [onClose])

  const handleSelect = async (id) => {
    const proj = await loadProjectFromStorage(id)
    if (proj) {
      onLoadProject(proj)
      onClose()
    }
  }

  // Deletes at once and offers Undo, which writes the same project back.
  const handleDelete = async (e, item) => {
    e.stopPropagation()
    const deleted = await loadProjectFromStorage(item.id)
    try {
      await deleteStoredProject(item.id)
    } catch (err) {
      showError(t('projects.deleteFailed', { name: item.name, error: describeSaveError(err) }))
      return
    }
    refreshList()
    const undo = async () => {
      try {
        await saveProjectToStorage(deleted)
        refreshList()
      } catch (err) {
        showError(t('projects.restoreFailed', { name: item.name, error: describeSaveError(err) }))
      }
    }
    showToast(t('common.deleted', { name: item.name }), deleted ? { action: { label: t('common.undo'), run: undo } } : {})
  }

  const handleExportJSON = async (e, id) => {
    e.stopPropagation()
    const proj = await loadProjectFromStorage(id)
    if (!proj) return
    const jsonStr = exportProjectToJSON(proj)
    const blob = new Blob([jsonStr], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${proj.name.replace(/\s+/g, '-').toLowerCase()}-project.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleImportJSON = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const imported = importProjectFromJSON(event.target.result)
        onLoadProject(imported)
        onClose()
      } catch (err) {
        showError(t('projects.importFailed', { error: err.message }))
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('projects.title')}
    >
      <div
        className="bg-surface-raised rounded-lg w-full max-w-xl p-5 shadow-dialog flex flex-col gap-4 text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line-subtle pb-3">
          <h2 className="text-lg font-semibold text-ink flex items-center gap-2">
            
            <span>{t('projects.title')}</span>
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 text-sm bg-surface-panel hover:bg-surface-hover text-ink rounded-sm border border-line-strong transition-colors"
            >
              {buttonText(t('projects.import'))}
            </button>
            <button
              ref={closeRef}
              onClick={onClose}
              className="text-ink-secondary hover:text-ink text-md font-semibold icon-button flex items-center justify-center rounded-sm hover:bg-surface-hover"
              aria-label={t('common.close')}
            >
              <Icon name="close" />
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={handleImportJSON}
        />

        {projects.length === 0 ? (
          <div className="py-12 text-center text-ink-tertiary text-md">
            <p>{t('projects.empty')}</p>
            <p className="text-sm mt-1">{t('projects.emptyHelp')}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 max-h-[350px] overflow-y-auto">
            {projects.map((item) => (
              <div
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`flex items-center justify-between p-3 rounded-md border cursor-pointer transition-colors ${
                  item.id === currentProjectId
                    ? 'bg-accent-subtle border-accent/55 text-ink'
                    : 'bg-surface-raised hover:bg-surface-hover border-line text-ink-secondary'
                }`}
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-md">{item.name}</span>
                  <span className="text-xs text-ink-tertiary">
                    {t('projects.updated', { date: new Date(item.updatedAt).toLocaleString(language()) })}
                  </span>
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={(e) => handleExportJSON(e, item.id)}
                    className="px-2 py-1 text-sm bg-surface-active hover:bg-surface-hover rounded-sm text-ink border border-line-strong transition-colors"
                    title={t('projects.exportHint')}
                  >
                    {buttonText(t('common.export'))}
                  </button>
                  <button
                    onClick={(e) => handleDelete(e, item)}
                    className="icon-button flex items-center justify-center text-sm text-danger-text hover:bg-danger-subtle rounded-sm transition-colors"
                    title={t('projects.delete')}
                    aria-label={t('common.deleteNamed', { name: item.name })}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default ProjectGalleryModal
