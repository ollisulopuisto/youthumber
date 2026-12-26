import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../Icon'
import { activeMaskUrl } from '../../modules/thumbnail/thumbnailState'
import { createStrokeHistory } from '../../modules/thumbnail/maskStrokes'
import { applyManualEdits } from '../../services/background-removal/composite'
import { matchShortcut, formatBinding, getShortcut } from '../../modules/shortcuts/shortcuts'
import { buttonText } from '../../modules/commands/buttonText'
import { useDialog } from '../../hooks/useDialog'
import { t } from '../../i18n/i18n'

const PREVIEW_MAX = 1100
const HARDNESS = 0.6

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })

/** Stamps soft round dots along a stroke; `value` is the mask value painted (0 erase, 255 restore). */
function paintStroke(ctx, stroke, from = 0) {
  const value = stroke.mode === 'erase' ? 0 : 255
  const r = stroke.size / 2
  const step = Math.max(1, r * 0.25)
  const stamp = (x, y) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(${value},${value},${value},1)`)
    g.addColorStop(HARDNESS, `rgba(${value},${value},${value},1)`)
    g.addColorStop(1, `rgba(${value},${value},${value},0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const pts = stroke.points
  if (pts.length === 1 || from === 0) stamp(pts[0].x, pts[0].y)
  for (let i = Math.max(1, from); i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const dist = Math.hypot(b.x - a.x, b.y - a.y)
    const n = Math.max(1, Math.ceil(dist / step))
    for (let k = 1; k <= n; k++) stamp(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)
  }
}

/**
 * Paints corrections onto a speaker's cutout mask: Erase takes parts away (a microphone the
 * automatic mask kept), Restore brings parts back. The result is a separate layer, so
 * running background removal again does not lose it.
 */
function MaskBrushModal({ speaker, onApply, onClose }) {
  const displayRef = useRef(null)
  const workRef = useRef(null) // canvases and pixel data, set once the images have loaded
  const historyRef = useRef(createStrokeHistory())
  const liveRef = useRef(null) // the stroke being drawn
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [mode, setMode] = useState('erase')
  const [size, setSize] = useState(40)
  const [cursor, setCursor] = useState(null)
  const [canStep, setCanStep] = useState({ undo: false, redo: false })
  const syncSteps = () =>
    setCanStep({ undo: historyRef.current.canUndo(), redo: historyRef.current.canRedo() })

  /** Draws the preview: all of it, or while a stroke is drawn only `box` ({ x, y, w, h } in
   * photo pixels), as redrawing it all takes longer than a frame. */
  const render = useCallback((box) => {
    const w = workRef.current
    if (!w) return
    const { W, H, pw, ph, editPrevCtx, edit, srcCtx, baseCtx, display } = w
    const kx = pw / W
    const ky = ph / H
    // One pixel more on each side: shrinking the photo mixes neighbours.
    const x = box ? Math.max(0, Math.floor(box.x * kx) - 1) : 0
    const y = box ? Math.max(0, Math.floor(box.y * ky) - 1) : 0
    const width = box ? Math.min(pw, Math.ceil((box.x + box.w) * kx) + 1) - x : pw
    const height = box ? Math.min(ph, Math.ceil((box.y + box.h) * ky) + 1) - y : ph
    if (width <= 0 || height <= 0) return // painted outside the photo
    editPrevCtx.clearRect(x, y, width, height)
    editPrevCtx.drawImage(edit, x / kx, y / ky, width / kx, height / ky, x, y, width, height)
    const pixels = (ctx) => ctx.getImageData(x, y, width, height).data
    const effective = applyManualEdits(pixels(baseCtx), pixels(editPrevCtx))
    const out = srcCtx.getImageData(x, y, width, height)
    for (let i = 0; i < out.data.length; i += 4) {
      const cut = (1 - effective[i] / 255) * 0.65
      const keep = 1 - cut
      out.data[i] = out.data[i] * keep + 255 * cut
      out.data[i + 1] *= keep
      out.data[i + 2] *= keep
      out.data[i + 3] = 255
    }
    display.putImageData(out, x, y)
  }, [])

  const redrawEdit = useCallback(() => {
    const w = workRef.current
    if (!w) return
    w.editCtx.clearRect(0, 0, w.W, w.H)
    if (w.initial) w.editCtx.drawImage(w.initial, 0, 0, w.W, w.H)
    for (const s of historyRef.current.strokes()) paintStroke(w.editCtx, s)
    render()
  }, [render])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [src, mask, initial] = await Promise.all([
          loadImage(speaker.sourceImageUrl),
          loadImage(activeMaskUrl(speaker)),
          speaker.manualMaskUrl ? loadImage(speaker.manualMaskUrl) : Promise.resolve(null),
        ])
        if (cancelled) return
        const W = src.naturalWidth
        const H = src.naturalHeight
        const scale = Math.min(1, PREVIEW_MAX / Math.max(W, H))
        const pw = Math.max(1, Math.round(W * scale))
        const ph = Math.max(1, Math.round(H * scale))
        const canvasOf = (cw, ch) => {
          const c = document.createElement('canvas')
          c.width = cw
          c.height = ch
          return c
        }
        const edit = canvasOf(W, H)
        const editPrev = canvasOf(pw, ph)
        const small = (img) => {
          const c = canvasOf(pw, ph)
          const ctx = c.getContext('2d', { willReadFrequently: true })
          ctx.drawImage(img, 0, 0, pw, ph)
          return ctx
        }
        // Sized before the context is used: changing a canvas's size later would wipe it.
        displayRef.current.width = pw
        displayRef.current.height = ph
        const display = displayRef.current.getContext('2d')
        workRef.current = {
          W,
          H,
          pw,
          ph,
          edit,
          editCtx: edit.getContext('2d'),
          editPrev,
          editPrevCtx: editPrev.getContext('2d', { willReadFrequently: true }),
          srcCtx: small(src),
          baseCtx: small(mask),
          initial,
          display,
        }
        redrawEdit()
        setReady(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    return () => {
      cancelled = true
      workRef.current = null
    }
  }, [speaker, redrawEdit])

  const undo = useCallback(() => {
    historyRef.current.undo()
    redrawEdit()
    syncSteps()
  }, [redrawEdit])
  const redo = useCallback(() => {
    historyRef.current.redo()
    redrawEdit()
    syncSteps()
  }, [redrawEdit])

  const { dialogRef, firstRef } = useDialog(onClose, (e) => {
    const step = { undo, redo }[matchShortcut(e)]
    step?.()
    return !!step
  })

  const toPhoto = (e) => {
    const rect = displayRef.current.getBoundingClientRect()
    const k = workRef.current.W / rect.width
    return { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k, k }
  }

  /** Redraws what a brush of `width` covers on its way from `a` to `b`. */
  const renderStroke = (a, b, width) =>
    render({
      x: Math.min(a.x, b.x) - width / 2,
      y: Math.min(a.y, b.y) - width / 2,
      w: Math.abs(a.x - b.x) + width,
      h: Math.abs(a.y - b.y) + width,
    })

  const onPointerDown = (e) => {
    if (!workRef.current || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y, k } = toPhoto(e)
    liveRef.current = { mode, size: size * k, points: [{ x, y }], drawn: 0 }
    paintStroke(workRef.current.editCtx, liveRef.current)
    liveRef.current.drawn = 1
    renderStroke({ x, y }, { x, y }, size * k)
  }

  const onPointerMove = (e) => {
    if (!workRef.current) return
    const rect = displayRef.current.getBoundingClientRect()
    setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top })
    if (!liveRef.current) return
    const { x, y } = toPhoto(e)
    const stroke = liveRef.current
    const from = stroke.points.at(-1)
    stroke.points.push({ x, y })
    paintStroke(workRef.current.editCtx, stroke, stroke.drawn)
    stroke.drawn = stroke.points.length
    renderStroke(from, { x, y }, stroke.size)
  }

  const endStroke = () => {
    if (!liveRef.current) return
    const { mode: m, size: s, points } = liveRef.current
    liveRef.current = null
    historyRef.current.push({ mode: m, size: s, points })
    syncSteps()
  }

  const done = () => {
    const w = workRef.current
    if (!w) return onClose()
    const changed = historyRef.current.strokes().length > 0
    // Nothing painted: keep what was there rather than rewriting an identical layer.
    if (!changed) return onClose()
    onApply(w.edit.toDataURL('image/png'))
  }

  const toolClass = (active) =>
    `px-3 rounded-md text-sm font-medium border transition-colors ${
      active
        ? 'bg-surface-active font-semibold border-line-strong text-ink'
        : 'bg-surface-panel border-line-strong text-ink-secondary hover:bg-surface-hover'
    }`
  const pill =
    'px-3 rounded-md text-sm border bg-surface-panel border-line-strong text-ink-secondary hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-surface-hover'
  const hint = (id) => formatBinding(getShortcut(id).bindings[0])

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('mask.title')}
    >
      <div
        className="bg-surface-raised rounded-lg shadow-dialog w-full max-w-5xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-line-subtle">
          <h2 className="text-md font-semibold text-ink">{t('mask.title')}</h2>
          <button
            ref={firstRef}
            onClick={onClose}
            className="text-ink-secondary hover:text-ink text-md rounded-sm px-1"
            aria-label={t('common.close')}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-line-subtle">
          <div className="flex gap-1.5" role="group" aria-label={t('mask.brush')}>
            <button className={toolClass(mode === 'erase')} aria-pressed={mode === 'erase'} onClick={() => setMode('erase')}>
              {buttonText(t('mask.erase'))}
            </button>
            <button className={toolClass(mode === 'restore')} aria-pressed={mode === 'restore'} onClick={() => setMode('restore')}>
              {buttonText(t('mask.restore'))}
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-secondary">
            {t('common.size')}
            <input
              type="range"
              min="4"
              max="160"
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              aria-label={t('mask.brushSize')}
              className="accent-accent w-36"
            />
            <span className="tabular-nums text-ink-secondary w-10">{size}px</span>
          </label>
          <div className="flex gap-1.5 ml-auto">
            <button className={pill} onClick={undo} disabled={!canStep.undo} title={`${t('common.undo')} ${hint('undo')}`}>
              {buttonText(t('common.undo'))}
            </button>
            <button className={pill} onClick={redo} disabled={!canStep.redo} title={`${t('cmd.redo')} ${hint('redo')}`}>
              {buttonText(t('cmd.redo'))}
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 overflow-auto p-4 flex items-center justify-center bg-surface-sunken">
          {failed && <p className="text-sm text-ink-secondary">{t('mask.loadFailed')}</p>}
          <div className="relative inline-block" style={failed ? { display: 'none' } : undefined}>
            <canvas
              ref={displayRef}
              className="block max-w-full max-h-[62vh] touch-none rounded-sm"
              style={{ cursor: 'none', opacity: ready ? 1 : 0 }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              onPointerLeave={() => setCursor(null)}
              aria-label={t('mask.canvas')}
            />
            {cursor && ready && (
              <div
                className="pointer-events-none absolute rounded-pill border border-on-image outline-1 outline-(--on-image-halo)"
                style={{
                  width: size,
                  height: size,
                  left: cursor.x - size / 2,
                  top: cursor.y - size / 2,
                }}
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-line-subtle">
          <p className="text-xs text-ink-tertiary">{t('mask.help')}</p>
          <div className="flex gap-1.5">
            {speaker.manualMaskUrl && (
              <button className={pill} onClick={() => onApply(null)}>
                {buttonText(t('mask.clear'))}
              </button>
            )}
            <button className={pill} onClick={onClose}>
              {buttonText(t('common.cancel'))}
            </button>
            <button className={toolClass(true)} onClick={done} disabled={!ready}>
              {buttonText(t('mask.done'))}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default MaskBrushModal
