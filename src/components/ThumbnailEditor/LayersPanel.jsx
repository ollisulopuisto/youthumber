import { speakerLabel } from '../../modules/thumbnail/thumbnailState'
import Icon from '../Icon'
import { withDecorLayer } from '../../modules/thumbnail/decor'
import { COMMANDS } from '../../modules/commands/commands'
import { useRef, useState } from 'react'
import { findElement } from '../../data/elements'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { quietUnless } from './quiet'
import { t } from '../../i18n/i18n'

function LayersPanel({ project, selectedLayer, onSelectLayer, onReorderLayers, onToggleVisibility, onAddElement, onAddText, onAddBug, onDeleteLayer, onRenameLayer }) {
  const bugInput = useRef(null)
  const [editing, setEditing] = useState(null) // { id, draft } while a name is being edited
  const editDone = useRef(false)
  const layerLabels = {
    text: { name: t('layers.headline'), icon: 'type' },
    decor: { name: t('common.graphics'), icon: 'shapes' },
    background: { name: t('common.background'), icon: 'image' },
  }
  ;(project.stickers ?? []).forEach((sticker) => {
    layerLabels[sticker.id] = {
      name: findElement(sticker.elementId)?.name ?? t('common.element'),
      icon: 'shapes',
    }
  })
  ;(project.textLayers ?? []).forEach((layer) => {
    layerLabels[layer.id] = {
      name: layer.text.split('\n')[0].trim() || t('common.text'),
      icon: 'type',
    }
  })
  ;(project.bugs ?? []).forEach((bug) => {
    layerLabels[bug.id] = { name: bug.name || t('common.logo'), icon: 'badge' }
  })
  project.speakers.forEach((speaker) => {
    layerLabels[speaker.id] = {
      name: speakerLabel(project, speaker.id),
      icon: 'user',
    }
  })

  // A name the user gave replaces the default one everywhere in the panel.
  Object.entries(project.layerNames ?? {}).forEach(([id, name]) => {
    if (layerLabels[id] && name) layerLabels[id] = { ...layerLabels[id], name }
  })

  // A speaker's layer is named by the speaker's own name (the field on its card), shown
  // as "Left · Name"; every other layer carries a name of its own.
  const speakerOf = (layerId) => project.speakers.find((sp) => sp.id === layerId)
  const editableName = (layerId, shownName) => speakerOf(layerId)?.name ?? shownName

  const startRename = (layerId, shownName) => {
    if (!onRenameLayer) return
    editDone.current = false
    setEditing({ id: layerId, draft: editableName(layerId, shownName) })
  }
  const finishRename = (layerId, shownName, save) => {
    if (editDone.current) return
    editDone.current = true
    const clean = (editing?.draft ?? '').trim()
    setEditing(null)
    if (!save) return
    const current = editableName(layerId, shownName)
    if (speakerOf(layerId)) {
      if (clean !== current) onRenameLayer?.(layerId, clean)
    } else if (clean === '' ? project.layerNames?.[layerId] : clean !== current) {
      onRenameLayer?.(layerId, clean)
    }
  }

  // Older projects don't list the Graphics layer; show it where the canvas draws it.
  const layerOrder = withDecorLayer(project.layerOrder)
  // Visual order: top of stack first
  const displayOrder = [...layerOrder].reverse()

  const moveLayer = (layerId, direction) => {
    const currentIndex = layerOrder.indexOf(layerId)
    if (currentIndex === -1) return

    const targetIndex = direction === 'up' ? currentIndex + 1 : currentIndex - 1
    if (targetIndex < 0 || targetIndex >= layerOrder.length) return

    const newOrder = [...layerOrder]
    const temp = newOrder[currentIndex]
    newOrder[currentIndex] = newOrder[targetIndex]
    newOrder[targetIndex] = temp

    onReorderLayers(newOrder)
  }

  const isVisible = (layerId) => {
    if (layerId === 'text') return project.text.visible
    if (layerId === 'decor') return project.decor?.visible ?? true
    const extraText = project.textLayers?.find((t) => t.id === layerId)
    if (extraText) return extraText.visible
    const bug = project.bugs?.find((b) => b.id === layerId)
    if (bug) return bug.visible
    const sticker = project.stickers?.find((s) => s.id === layerId)
    if (sticker) return sticker.visible
    const speaker = project.speakers.find((s) => s.id === layerId)
    return speaker ? speaker.visible : true
  }

  return (
    <div className="p-(--pad-panel) flex flex-col gap-(--row-gap)">
      <div className="flex items-center justify-between border-b border-line-subtle pb-2">
        <h3 className="text-sm font-semibold text-ink-secondary" title={t('layers.order')}>
          {t('layers.title')}
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={onAddText}
            {...commandProps('addText')}
            className="text-xs px-2 py-1 button-soft"
          >
            {buttonText(t('layers.addText'))}
          </button>
          <button
            onClick={() => bugInput.current?.click()}
            className="text-xs px-2 py-1 button-soft"
            title={t('layers.addBugHint')}
          >
            {buttonText(t('layers.addBug'))}
          </button>
          <input
            ref={bugInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) onAddBug(file)
            }}
          />
          <button
            onClick={onAddElement}
            {...commandProps('addElement')}
            className="text-xs px-2 py-1 button-soft"
          >
            {buttonText(t('layers.addElement'))}
          </button>
        </div>
      </div>

      <div role="listbox" aria-label={t('layers.title')} className="flex flex-col gap-(--list-gap)">
        {displayOrder.map((layerId) => {
          const info = layerLabels[layerId] || { name: layerId, icon: 'shapes' }
          const isSelected = selectedLayer === layerId
          const visible = isVisible(layerId)
          const quiet = quietUnless(isSelected)
          const actualIndex = layerOrder.indexOf(layerId)
          const canMoveUp = actualIndex < layerOrder.length - 1
          const canMoveDown = actualIndex > 0

          return (
            <div
              key={layerId}
              role="option"
              aria-selected={isSelected}
              tabIndex={0}
              onClick={() => onSelectLayer(layerId)}
              onKeyDown={(e) => {
                // Keys from a focused row button belong to that button.
                if (e.target !== e.currentTarget) return
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectLayer(layerId)
                } else if (e.key === 'F2') {
                  e.preventDefault()
                  startRename(layerId, info.name)
                }
              }}
              className={`flex items-center justify-between px-2.5 py-(--list-pad-y) rounded-md text-sm cursor-pointer border transition-colors select-none group ${
                isSelected
                  ? 'bg-accent-subtle border-accent/55 text-ink'
                  : 'border-transparent hover:bg-surface-hover hover:border-line text-ink'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon name={info.icon} />
                {editing?.id === layerId ? (
                  <input
                    type="text"
                    autoFocus
                    aria-label={t('layers.nameOf', { name: info.name })}
                    value={editing.draft}
                    onChange={(e) => setEditing({ id: layerId, draft: e.target.value })}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === 'Enter') finishRename(layerId, info.name, true)
                      else if (e.key === 'Escape') finishRename(layerId, info.name, false)
                    }}
                    onBlur={() => finishRename(layerId, info.name, true)}
                    onFocus={(e) => e.target.select()}
                    className="w-[130px] rounded-sm bg-surface-sunken border border-accent px-1 py-0.5 text-sm text-ink"
                  />
                ) : (
                  <span
                    className="font-medium truncate max-w-[220px]"
                    title={onRenameLayer ? t('layers.renameHint') : undefined}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      startRename(layerId, info.name)
                    }}
                  >
                    {info.name}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {/* Delete button: the layers the Delete command (Delete/Backspace) covers */}
                {onDeleteLayer && COMMANDS.find((c) => c.id === 'delete')?.appliesTo(layerId, project) && (
                  <button
                    onClick={() => onDeleteLayer(layerId)}
                    aria-label={t('common.deleteNamed', { name: info.name })}
                    className={`icon-button rounded-sm flex items-center justify-center text-ink-secondary hover:text-danger-text hover:bg-danger-subtle ${quiet}`}
                    {...commandProps('delete')}
                  >
                    <Icon name="trash" />
                  </button>
                )}

                {/* Visibility button */}
                {layerId !== 'background' && (
                  <button
                    onClick={() => onToggleVisibility(layerId)}
                    aria-label={visible ? t('layers.hideNamed', { name: info.name }) : t('layers.showNamed', { name: info.name })}
                    className={`icon-button rounded-sm flex items-center justify-center text-ink-secondary hover:bg-surface-active ${visible ? quiet : ''}`}
                    title={visible ? t('layers.hide') : t('layers.show')}
                  >
                    <Icon name={visible ? 'eye' : 'eye-off'} />
                  </button>
                )}

                {/* Move up */}
                <button
                  onClick={() => moveLayer(layerId, 'up')}
                  disabled={!canMoveUp}
                  aria-label={t('layers.upNamed', { name: info.name })}
                  className={`icon-button rounded-sm flex items-center justify-center text-xs text-ink-secondary hover:bg-surface-active disabled:text-ink-disabled disabled:hover:bg-transparent ${quiet}`}
                  title={t('layers.up')}
                >
                  ▲
                </button>

                {/* Move down */}
                <button
                  onClick={() => moveLayer(layerId, 'down')}
                  disabled={!canMoveDown}
                  aria-label={t('layers.downNamed', { name: info.name })}
                  className={`icon-button rounded-sm flex items-center justify-center text-xs text-ink-secondary hover:bg-surface-active disabled:text-ink-disabled disabled:hover:bg-transparent ${quiet}`}
                  title={t('layers.down')}
                >
                  ▼
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default LayersPanel
