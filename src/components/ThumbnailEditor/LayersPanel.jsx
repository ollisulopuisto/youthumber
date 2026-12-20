import { speakerLabel } from '../../modules/thumbnail/thumbnailState'
import Icon from '../Icon'
import { withDecorLayer } from '../../modules/thumbnail/decor'
import { COMMANDS } from '../../modules/commands/commands'
import { useRef, useState } from 'react'
import { findElement } from '../../data/elements'

function LayersPanel({ project, selectedLayer, onSelectLayer, onReorderLayers, onToggleVisibility, onAddElement, onAddText, onAddBug, onDeleteLayer, onRenameLayer }) {
  const bugInput = useRef(null)
  const [editing, setEditing] = useState(null) // { id, draft } while a name is being edited
  const editDone = useRef(false)
  const layerLabels = {
    text: { name: 'Headline Text', icon: 'T', color: 'text-accent-400' },
    decor: { name: 'Graphics', icon: 'G', color: 'text-accent-400' },
    background: { name: 'Background', icon: 'B', color: 'text-emerald-400' },
  }
  ;(project.stickers ?? []).forEach((sticker) => {
    layerLabels[sticker.id] = {
      name: findElement(sticker.elementId)?.name ?? 'Element',
      icon: '★',
      color: 'text-accent-400',
    }
  })
  ;(project.textLayers ?? []).forEach((layer) => {
    layerLabels[layer.id] = {
      name: layer.text.split('\n')[0].trim() || 'Text',
      icon: 'T',
      color: 'text-accent-300',
    }
  })
  ;(project.bugs ?? []).forEach((bug) => {
    layerLabels[bug.id] = { name: bug.name || 'Logo', icon: '◆', color: 'text-accent-400' }
  })
  project.speakers.forEach((speaker, i) => {
    layerLabels[speaker.id] = {
      name: speakerLabel(project, speaker.id),
      icon: String(i + 1),
      color: 'text-accent-400',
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
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-3.5 flex flex-col gap-2.5 shadow-lg h-full">
      <div className="flex items-center justify-between border-b border-gray-800 pb-2">
        <h3 className="text-xs font-bold text-gray-400 flex items-center gap-1.5">
          <span>Layers</span>
          <span className="text-[11px] lowercase text-gray-500 font-normal">(top to bottom)</span>
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-500 tabular-nums">{layerOrder.length} items</span>
          <button
            onClick={onAddText}
            className="text-[11px] px-2 py-1 rounded bg-accent-600 hover:bg-accent-500 text-white font-bold"
          >
            + Text
          </button>
          <button
            onClick={() => bugInput.current?.click()}
            className="text-[11px] px-2 py-1 rounded bg-accent-600 hover:bg-accent-500 text-white font-bold"
            title="Add a logo or bug image"
          >
            + Bug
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
            className="text-[11px] px-2 py-1 rounded bg-accent-600 hover:bg-accent-500 text-white font-bold"
          >
            + Element
          </button>
        </div>
      </div>

      <div role="listbox" aria-label="Layers" className="flex flex-col gap-1.5">
        {displayOrder.map((layerId) => {
          const info = layerLabels[layerId] || { name: layerId, icon: '•', color: 'text-gray-300' }
          const isSelected = selectedLayer === layerId
          const visible = isVisible(layerId)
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
              className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer border transition-all select-none focus-visible:outline-2 focus-visible:outline-accent-300 ${
                isSelected
                  ? 'bg-accent-500/15 border-accent-500/50 text-white shadow-xs'
                  : 'bg-gray-800/60 hover:bg-gray-850 border-gray-700/60 text-gray-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-5 h-5 rounded flex items-center justify-center font-bold text-[11px] bg-gray-950 border border-gray-700 ${info.color}`}
                >
                  {info.icon}
                </span>
                {editing?.id === layerId ? (
                  <input
                    type="text"
                    autoFocus
                    aria-label={`Name of ${info.name}`}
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
                    className="w-[130px] rounded bg-gray-950 border border-accent-500 px-1 py-0.5 text-xs text-white outline-none"
                  />
                ) : (
                  <span
                    className="font-medium truncate max-w-[130px]"
                    title={onRenameLayer ? 'Double-click to rename (F2)' : undefined}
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
                    aria-label={`Delete ${info.name}`}
                    className="w-6 h-6 rounded flex items-center justify-center text-xs text-red-400 hover:bg-red-950 hover:text-red-300 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400"
                    title="Delete layer (Delete)"
                  >
                    <Icon name="trash" />
                  </button>
                )}

                {/* Visibility button */}
                {layerId !== 'background' && (
                  <button
                    onClick={() => onToggleVisibility(layerId)}
                    aria-label={visible ? `Hide ${info.name}` : `Show ${info.name}`}
                    className={`w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-gray-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400 ${
                      visible ? 'text-gray-300' : 'text-gray-600'
                    }`}
                    title={visible ? 'Hide layer' : 'Show layer'}
                  >
                    <Icon name={visible ? 'eye' : 'eye-off'} />
                  </button>
                )}

                {/* Move up */}
                <button
                  onClick={() => moveLayer(layerId, 'up')}
                  disabled={!canMoveUp}
                  aria-label={`Move ${info.name} up`}
                  className="w-5 h-5 rounded flex items-center justify-center text-[11px] bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:hover:bg-gray-800 text-gray-300 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400"
                  title="Move layer up"
                >
                  ▲
                </button>

                {/* Move down */}
                <button
                  onClick={() => moveLayer(layerId, 'down')}
                  disabled={!canMoveDown}
                  aria-label={`Move ${info.name} down`}
                  className="w-5 h-5 rounded flex items-center justify-center text-[11px] bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:hover:bg-gray-800 text-gray-300 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400"
                  title="Move layer down"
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
