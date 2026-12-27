import Icon from '../Icon'
import LayerPicture from './LayerPicture'
import { withDecorLayer } from '../../modules/thumbnail/decor'
import { COMMANDS, layerLabel, stepLayerOrder } from '../../modules/commands/commands'
import { useLayoutEffect, useRef, useState } from 'react'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { quietUnless } from './quiet'
import { t } from '../../i18n/i18n'

function LayersPanel({ project, selectedLayer, onSelectLayer, onReorderLayers, onToggleVisibility, onAddElement, onAddText, onAddBug, onDeleteLayer, onRenameLayer, flash }) {
  const bugInput = useRef(null)
  const [editing, setEditing] = useState(null) // { id, draft } while a name is being edited
  const editDone = useRef(false)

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
  // Top of the stack first.
  const displayOrder = [...withDecorLayer(project.layerOrder)].reverse()

  // A row that changes its place slides there from where it was.
  const listRef = useRef(null)
  const placesRef = useRef({ project: null, tops: new Map() })
  const orderKey = displayOrder.join(' ')
  useLayoutEffect(() => {
    const old = placesRef.current
    const tops = new Map()
    for (const row of listRef.current.children) {
      const { layer } = row.dataset
      tops.set(layer, row.offsetTop - listRef.current.offsetTop)
      delete row.dataset.moved
      if (old.project !== project.id || !old.tops.has(layer)) continue
      const from = old.tops.get(layer) - tops.get(layer)
      if (!from) continue
      row.style.setProperty('--moved-from', `${from}px`)
      void row.offsetWidth // starts the slide again when the row was already on its way
      row.dataset.moved = ''
    }
    placesRef.current = { project: project.id, tops }
  }, [orderKey, project.id])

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
            className="text-xs px-2 button-soft"
          >
            {buttonText(t('layers.addText'))}
          </button>
          <button
            onClick={() => bugInput.current?.click()}
            className="text-xs px-2 button-soft"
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
            className="text-xs px-2 button-soft"
          >
            {buttonText(t('layers.addElement'))}
          </button>
        </div>
      </div>

      <div ref={listRef} role="listbox" aria-label={t('layers.title')} className="flex flex-col gap-(--list-gap)">
        {displayOrder.map((layerId) => {
          const name = layerLabel(layerId, project) || layerId
          const isSelected = selectedLayer === layerId
          const visible = isVisible(layerId)
          const quiet = quietUnless(isSelected)
          const orderUp = stepLayerOrder(project.layerOrder, layerId, 1)
          const orderDown = stepLayerOrder(project.layerOrder, layerId, -1)

          return (
            <div
              key={layerId}
              role="option"
              data-layer={layerId}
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
                  startRename(layerId, name)
                }
              }}
              className={`relative flex items-center justify-between px-2.5 py-(--list-pad-y) rounded-md text-sm cursor-pointer border transition-colors select-none group ${
                isSelected
                  ? 'bg-accent-subtle border-accent/55 text-ink'
                  : 'border-transparent hover:bg-surface-hover hover:border-line text-ink'
              }`}
            >
              {flash?.layers.includes(layerId) && (
                <span key={flash.step} data-flash className="flash absolute -inset-px rounded-md bg-accent/25 outline-2 outline-accent" />
              )}
              <div className="flex items-center gap-2.5 min-w-0">
                <LayerPicture layerId={layerId} project={project} />
                {editing?.id === layerId ? (
                  <input
                    type="text"
                    autoFocus
                    aria-label={t('layers.nameOf', { name })}
                    value={editing.draft}
                    onChange={(e) => setEditing({ id: layerId, draft: e.target.value })}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === 'Enter') finishRename(layerId, name, true)
                      else if (e.key === 'Escape') finishRename(layerId, name, false)
                    }}
                    onBlur={() => finishRename(layerId, name, true)}
                    onFocus={(e) => e.target.select()}
                    className="w-[130px] rounded-sm bg-surface-sunken border border-accent px-1 text-sm text-ink"
                  />
                ) : (
                  <span
                    className="font-medium truncate max-w-[220px]"
                    title={onRenameLayer ? t('layers.renameHint') : undefined}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      startRename(layerId, name)
                    }}
                  >
                    {name}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {/* Delete button: the layers the Delete command (Delete/Backspace) covers */}
                {onDeleteLayer && COMMANDS.find((c) => c.id === 'delete')?.appliesTo(layerId, project) && (
                  <button
                    onClick={() => onDeleteLayer(layerId)}
                    aria-label={t('common.deleteNamed', { name })}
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
                    aria-label={visible ? t('layers.hideNamed', { name }) : t('layers.showNamed', { name })}
                    className={`icon-button rounded-sm flex items-center justify-center text-ink-secondary hover:bg-surface-active ${visible ? quiet : ''}`}
                    title={visible ? t('layers.hide') : t('layers.show')}
                  >
                    <Icon name={visible ? 'eye' : 'eye-off'} />
                  </button>
                )}

                {/* Move up */}
                <button
                  onClick={() => onReorderLayers(orderUp)}
                  disabled={!orderUp}
                  aria-label={t('layers.upNamed', { name })}
                  className={`icon-button rounded-sm flex items-center justify-center text-xs text-ink-secondary hover:bg-surface-active disabled:text-ink-disabled disabled:hover:bg-transparent ${quiet}`}
                  title={t('layers.up')}
                >
                  ▲
                </button>

                {/* Move down */}
                <button
                  onClick={() => onReorderLayers(orderDown)}
                  disabled={!orderDown}
                  aria-label={t('layers.downNamed', { name })}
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
