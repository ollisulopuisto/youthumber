import { useEffect, useLayoutEffect, useRef, useImperativeHandle } from 'react'
import * as fabric from 'fabric'
import { cropOffset, cropSource, normalizeCrop, visibleShare } from '../../modules/thumbnail/imageCrop'
import { clipToPanel } from '../../modules/thumbnail/panelClip'
import {
  isSpeakerLayer,
  isStickerLayer,
  isTextLayer,
  isExtraTextLayer,
  isBugLayer,
  panelFor,
} from '../../modules/thumbnail/thumbnailState'
import { ElementObject, elementObjectProps } from '../../modules/thumbnail/elementObject'
import { saveExportedImage } from '../../services/exportImage'
import {
  gradientSpec,
  photoFilterValues,
  vignetteColorStops,
} from '../../modules/thumbnail/backgroundRender'
import { webFontArrival } from '../../services/webFonts'
import { EffectText, applyTextColorEffects, effectsFromState } from '../../modules/thumbnail/effectText'
import { skewXToSlant } from '../../modules/thumbnail/textEffects'
import { DECOR_LAYER_ID, withDecorLayer } from '../../modules/thumbnail/decor'
import { DecorLayer } from '../../modules/thumbnail/decorObject'
import { installAlphaHitTest } from '../../modules/thumbnail/alphaHitTest'
import { watchPlace } from '../../modules/thumbnail/watchPlace'
import { onPage } from '../../modules/thumbnail/floatingPosition'
import { handleColors } from '../../modules/thumbnail/handleColors'
import { preferActiveTarget } from '../../modules/thumbnail/selectionTarget'
import { readable } from '../../modules/thumbnail/pictureCheck'
import { coveredAreas, LISTED_WIDTH } from '../../modules/thumbnail/safeAreas'
import { t } from '../../i18n/i18n'

const MAX_BACKGROUND_SIDE = 4096
// Fabric builds its WebGL filter backend at load time with a 2048px texture limit, so
// raising textureSize alone does nothing; rebuild the backend after raising it.
if (fabric.config.textureSize < MAX_BACKGROUND_SIDE) {
  fabric.config.textureSize = MAX_BACKGROUND_SIDE
  fabric.setFilterBackend(fabric.initFilterBackend())
}

/**
 * Puts an image layer on the canvas. The layer's x, y, scale and angle are those of the whole
 * (uncropped) image; a crop shows part of it, drawn so the kept pixels stay where they were.
 * The image's full size is kept in data.naturalWidth/Height, since width/height shrink with the crop.
 */
function placeImage(img, rawCrop, x, y, scaleX, scaleY, angle, flipX) {
  const crop = normalizeCrop(rawCrop)
  const { naturalWidth, naturalHeight } = img.data
  const source = cropSource(naturalWidth, naturalHeight, crop)
  const offset = cropOffset(naturalWidth, naturalHeight, crop, scaleX, scaleY, angle, flipX)
  img.set({
    cropX: source.cropX,
    cropY: source.cropY,
    width: source.width,
    height: source.height,
    left: x + offset.dx,
    top: y + offset.dy,
    scaleX,
    scaleY,
    angle,
    flipX,
  })
  img.data.crop = crop
}

/** The whole image's centre for an image layer the user has just moved or resized. */
function anchorOf(obj) {
  const { naturalWidth, naturalHeight, crop } = obj.data
  const offset = cropOffset(naturalWidth, naturalHeight, crop, obj.scaleX || 1, obj.scaleY || 1, obj.angle || 0, !!obj.flipX)
  return { x: Math.round((obj.left || 0) - offset.dx), y: Math.round((obj.top || 0) - offset.dy) }
}

const rgb = (color) => new fabric.Color(color).getSource().slice(0, 3)

/** The colours that decide whether a text can be told from what is behind it. */
function textColours(state) {
  const inks = [state.fillColor]
  if (state.fillGradient && state.fillColor2) inks.push(state.fillColor2)
  if (state.accentLines && state.accentLines !== 'none' && state.accentStyle !== 'box' && state.accentColor) inks.push(state.accentColor)
  let edge = null
  if ((state.extrudeDepth || 0) >= 4) edge = state.extrudeColor || '#000000'
  if ((state.strokeWidth || 0) >= 2) edge = state.strokeColor || '#000000'
  const splash = state.splashStyle && state.splashStyle !== 'none' ? state.splashColor : null
  return { inks: inks.map(rgb), edge: edge && rgb(edge), splash: splash && rgb(splash) }
}

function ThumbnailStudioCanvas(
  {
    project,
    ref,
    selectedLayer,
    onSelectLayer,
    onUpdateSpeakerTransform,
    onUpdateTextLayer,
    onUpdateSticker,
    onUpdateBug,
    onSelectionRectChange,
    onContextMenu,
    safeAreas = false,
    flash,
  }
) {
  const fitRef = useRef(null)
  const backgroundImageRef = useRef(null) // { url, img, blur, brightness }
  const backgroundFillKeyRef = useRef(null)
  const latestBackgroundRef = useRef(project.background)
  const containerRef = useRef(null)
  const flashRef = useRef(null)
  const canvasElRef = useRef(null)
  const fabricCanvasRef = useRef(null)
  const isUpdatingFromStateRef = useRef(false)
  const latestProjectRef = useRef(project)
  useLayoutEffect(() => { latestProjectRef.current = project }, [project])
  // Read from Fabric's listeners, which are set up once per canvas.
  const callbacksRef = useRef({})
  useLayoutEffect(() => { callbacksRef.current = { onSelectionRectChange, onContextMenu } }, [onSelectionRectChange, onContextMenu])
  const reportSelectionRef = useRef(() => {})
  const canvasWidth = project.canvas?.width || 1280
  const canvasHeight = project.canvas?.height || 720
  const aspectRatio = canvasWidth / canvasHeight

  // The handles' colours are read again when the page's look changes.
  useEffect(() => {
    const recolor = () => {
      const canvas = fabricCanvasRef.current
      canvas?.getObjects().forEach((object) => object.set(handleColors()))
      canvas?.requestRenderAll()
    }
    window.addEventListener('appearancechange', recolor)
    return () => window.removeEventListener('appearancechange', recolor)
  }, [])

  // 1. Initialize Fabric.js Canvas in the project's selected aspect ratio.
  useEffect(() => {
    if (!canvasElRef.current) return

    const canvas = new fabric.Canvas(canvasElRef.current, {
      width: canvasWidth,
      height: canvasHeight,
      backgroundColor: project.background.color || '#111827',
      selection: true,
      preserveObjectStacking: true,
    })

    fabricCanvasRef.current = canvas
    installAlphaHitTest(canvas)

    // With preserveObjectStacking, Fabric gives every click to the topmost object under
    // the pointer, so a selected speaker partly covered by another couldn't be dragged.
    // Keep the selected layer while the click lands on it (or its handles).
    const findTopmostTarget = canvas.findTarget.bind(canvas)
    canvas.findTarget = (e) => preferActiveTarget(canvas, e, findTopmostTarget)

    // Where the selected object is on screen, for the selection bar: its bounding box in
    // window pixels, cut to the canvas. Null while nothing is selected or it's being dragged.
    let dragging = false
    let lastRect = null
    const sendRect = (rect) => {
      const key = rect && `${rect.left},${rect.top},${rect.width},${rect.height}`
      if (key === lastRect) return
      lastRect = key
      callbacksRef.current.onSelectionRectChange?.(rect)
    }
    const reportSelection = () => {
      const active = canvas.getActiveObject()
      if (!active || dragging || !canvas.upperCanvasEl) return sendRect(null)
      const el = canvas.upperCanvasEl.getBoundingClientRect()
      const rect = onPage(active.getBoundingRect(), canvas.getZoom(), { left: el.left, top: el.top, width: el.width, height: el.height }, active.oCoords?.mtr)
      sendRect(rect && {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      })
    }
    reportSelectionRef.current = reportSelection
    const hideSelection = () => sendRect(null)
    const startDrag = () => {
      dragging = true
      hideSelection()
    }

    // Selection event listeners
    canvas.on('selection:created', (e) => {
      const activeObj = e.selected?.[0]
      if (activeObj?.data?.layerId) {
        onSelectLayer?.(activeObj.data.layerId)
      }
      reportSelection()
    })

    canvas.on('selection:updated', (e) => {
      const activeObj = e.selected?.[0]
      if (activeObj?.data?.layerId) {
        onSelectLayer?.(activeObj.data.layerId)
      }
      reportSelection()
    })

    canvas.on('selection:cleared', () => {
      // Not when the editor itself moved the selection off the canvas (see the sync below).
      if (!isUpdatingFromStateRef.current) onSelectLayer?.(null)
      hideSelection()
    })

    canvas.on('mouse:down', hideSelection)
    canvas.on('object:moving', startDrag)
    canvas.on('object:scaling', startDrag)
    canvas.on('object:rotating', startDrag)
    canvas.on('mouse:up', () => {
      dragging = false
      reportSelection()
    })
    canvas.on('object:modified', reportSelection)

    // Right-click: select what's under the pointer and open the editor's menu for it,
    // instead of the browser's (or WebKit's) own.
    const handleContextMenu = (e) => {
      e.preventDefault()
      const { target } = canvas.findTarget(e)
      const layerId = target?.data?.layerId
      if (!layerId || !target.selectable) return
      if (canvas.getActiveObject() !== target) {
        canvas.setActiveObject(target)
        canvas.requestRenderAll()
      }
      callbacksRef.current.onContextMenu?.({ layerId, x: e.clientX, y: e.clientY })
    }
    const upperCanvasEl = canvas.upperCanvasEl
    upperCanvasEl.addEventListener('contextmenu', handleContextMenu)

    // A press anywhere else on the page ends the writing. Fabric keeps a text locked in its place
    // while it is written, and the keys would go nowhere once the focus had moved.
    const endWriting = (e) => {
      const active = canvas.getActiveObject()
      if (active?.isEditing && !canvas.wrapperEl.contains(e.target)) {
        active.exitEditing()
        canvas.requestRenderAll()
      }
    }
    document.addEventListener('pointerdown', endWriting, true)

    // Transform modification listeners
    canvas.on('object:modified', (e) => {
      if (isUpdatingFromStateRef.current) return
      const obj = e.target
      if (!obj || !obj.data?.layerId) return

      const layerId = obj.data.layerId

      if (isSpeakerLayer(layerId)) {
        const anchor = anchorOf(obj)
        onUpdateSpeakerTransform?.(layerId, {
          x: anchor.x,
          y: anchor.y,
          scaleX: Number((obj.scaleX || 1).toFixed(3)),
          scaleY: Number((obj.scaleY || 1).toFixed(3)),
          rotation: Math.round(obj.angle || 0),
          flipX: !!obj.flipX,
        })
      } else if (isStickerLayer(layerId)) {
        // Resizing changes the element's size, not its scale, so its lines stay even.
        onUpdateSticker?.(layerId, {
          x: Math.round(obj.left || 0),
          y: Math.round(obj.top || 0),
          width: Math.round((obj.width || 1) * (obj.scaleX || 1)),
          height: Math.round((obj.height || 1) * (obj.scaleY || 1)),
          rotation: Math.round(obj.angle || 0),
          flipX: !!obj.flipX,
        })
      } else if (isBugLayer(layerId)) {
        // Like elements: resizing changes the size, and the image is re-scaled from it.
        const anchor = anchorOf(obj)
        const share = visibleShare(obj.data.crop)
        onUpdateBug?.(layerId, {
          x: anchor.x,
          y: anchor.y,
          width: Math.round(obj.getScaledWidth() / share.x),
          height: Math.round(obj.getScaledHeight() / share.y),
          rotation: Math.round(obj.angle || 0),
          flipX: !!obj.flipX,
        })
      } else if (isTextLayer(layerId)) {
        // Leaving a text that was written says "modified" too; its place is what it was.
        if (!e.transform) return
        onUpdateTextLayer?.(
          {
            transform: {
              x: Math.round(obj.left || 0),
              y: Math.round(obj.top || 0),
              scaleX: Number((obj.scaleX || 1).toFixed(3)),
              scaleY: Number((obj.scaleY || 1).toFixed(3)),
              rotation: Math.round(obj.angle || 0),
            },
            slant: skewXToSlant(obj.skewX),
          },
          layerId
        )
      }
    })

    // Fit the 16:9 canvas inside the available box — both width and height. Sizing by
    // width alone cut off the top and bottom whenever the area was wide and short.
    const updateCanvasScale = () => {
      if (!fitRef.current || !containerRef.current || !fabricCanvasRef.current) return
      const box = fitRef.current
      const fitWidth = Math.min(
        canvasWidth,
        box.clientWidth,
        (box.clientHeight || Infinity) * aspectRatio
      )
      containerRef.current.style.width = `${fitWidth}px`
      const scale = fitWidth / canvasWidth
      const canvas = fabricCanvasRef.current
      canvas.setDimensions({
        width: canvasWidth * scale,
        height: canvasHeight * scale,
      })
      canvas.setZoom(scale)
      canvas.requestRenderAll()
      reportSelection()
    }

    let resizeFrame = 0
    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(updateCanvasScale)
    })

    if (fitRef.current) {
      resizeObserver.observe(fitRef.current)
    }

    updateCanvasScale()

    // The editor scrolls, and the toolbar can grow; the bar follows the object.
    const stopWatching = fitRef.current ? watchPlace(fitRef.current, reportSelection) : () => {}
    window.addEventListener('scroll', reportSelection, true)
    window.addEventListener('resize', reportSelection)

    return () => {
      stopWatching()
      window.removeEventListener('scroll', reportSelection, true)
      window.removeEventListener('resize', reportSelection)
      upperCanvasEl.removeEventListener('contextmenu', handleContextMenu)
      document.removeEventListener('pointerdown', endWriting, true)
      reportSelectionRef.current = () => {}
      callbacksRef.current.onSelectionRectChange?.(null)
      resizeObserver.disconnect()
      cancelAnimationFrame(resizeFrame)
      // The cached background photo belongs to this canvas; a remount (React StrictMode
      // mounts twice in dev) must load it again for the new one.
      backgroundImageRef.current = null
      backgroundFillKeyRef.current = null
      if (fabricCanvasRef.current) {
        fabricCanvasRef.current.dispose()
        fabricCanvasRef.current = null
      }
    }
  }, [canvasWidth, canvasHeight])

  // Background photo: loaded once per URL, filters re-applied only when blur/darken change
  // (re-loading a full-HD photo and re-blurring it on every edit made sliders crawl).
  function syncBackgroundImage(canvasAtCall, bg) {
    const cached = backgroundImageRef.current
    const applyFilters = (entry) => {
      // Photos load asynchronously; draw on whichever canvas is live by then.
      const canvas = fabricCanvasRef.current ?? canvasAtCall
      const { blur, brightness } = photoFilterValues(latestBackgroundRef.current)
      if (entry.blur === blur && entry.brightness === brightness && canvas.backgroundImage === entry.img) {
        return
      }
      entry.img.filters = [
        blur > 0 && new fabric.filters.Blur({ blur }),
        brightness !== 0 && new fabric.filters.Brightness({ brightness }),
      ].filter(Boolean)
      entry.img.applyFilters()
      entry.blur = blur
      entry.brightness = brightness
      const replaced = canvas.backgroundImage
      canvas.backgroundImage = entry.img
      canvas.requestRenderAll()
      // A filtered photo holds a full-size WebGL texture and two canvases until disposed.
      if (replaced && replaced !== entry.img && replaced instanceof fabric.Image) replaced.dispose()
    }

    if (cached?.url === bg.imageUrl) {
      if (cached.img) applyFilters(cached)
      return
    }

    // A photo replaced while off screen (e.g. under a gradient) is never swapped out below.
    if (cached?.img && canvasAtCall.backgroundImage !== cached.img) cached.img.dispose()
    const entry = { url: bg.imageUrl, img: null, blur: null, brightness: null }
    backgroundImageRef.current = entry
    fabric.Image.fromURL(bg.imageUrl, { crossOrigin: 'anonymous' }).then((loaded) => {
        if (!fabricCanvasRef.current || backgroundImageRef.current !== entry) return
        // WebGL filters fail on textures larger than fabric.textureSize; shrink huge photos.
        let img = loaded
        const longest = Math.max(loaded.width || 1, loaded.height || 1)
        if (longest > MAX_BACKGROUND_SIDE) {
          const shrink = MAX_BACKGROUND_SIDE / longest
          const el = document.createElement('canvas')
          el.width = Math.round(loaded.width * shrink)
          el.height = Math.round(loaded.height * shrink)
          el.getContext('2d').drawImage(loaded.getElement(), 0, 0, el.width, el.height)
          img = new fabric.Image(el)
        }
        const scale = Math.max(canvasWidth / (img.width || 1), canvasHeight / (img.height || 1))
        img.set({
          originX: 'center',
          originY: 'center',
          left: canvasWidth / 2,
          top: canvasHeight / 2,
          scaleX: scale,
          scaleY: scale,
          selectable: false,
          evented: false,
        })
        entry.img = img
        applyFilters(entry)
      })
  }

  // Vignette: a click-through radial overlay just above the background, below everything else.
  function syncVignette(canvas, strength) {
    let vignette = canvas.getObjects().find((o) => o.data?.role === 'vignette')
    if (!strength) {
      if (vignette) canvas.remove(vignette)
      return
    }
    if (!vignette) {
      vignette = new fabric.Rect({
        left: 0,
        top: 0,
        width: canvasWidth,
        height: canvasHeight,
        selectable: false,
        evented: false,
        data: { role: 'vignette' },
      })
      canvas.add(vignette)
    }
    vignette.set({
      fill: new fabric.Gradient({
        ...gradientSpec({ colors: ['#000', '#000'], type: 'radial' }, canvasWidth, canvasHeight),
        colorStops: vignetteColorStops(strength),
      }),
    })
  }

  // Helper function to sync a speaker object
  function syncSpeakerObject(canvas, speakerState, layerId) {
    const existing = canvas.getObjects().find((o) => o.data?.layerId === layerId)
    const imageSrc = speakerState.cutoutUrl || speakerState.sourceImageUrl

    if (!speakerState.visible || !imageSrc) {
      if (existing) {
        canvas.remove(existing)
      }
      return
    }

    if (existing && existing.data?.currentSrc === imageSrc) {
      // Just update transform
      const t = speakerState.transform
      placeImage(existing, speakerState.crop, t.x, t.y, t.scaleX, t.scaleY, t.rotation, !!t.flipX)
      existing.set({ visible: speakerState.visible })
      existing.setCoords()
    } else {
      if (existing) {
        canvas.remove(existing)
      }
      fabric.Image.fromURL(imageSrc, { crossOrigin: 'anonymous' }).then((img) => {
        const live = fabricCanvasRef.current
        if (!live || live !== canvas) return
        // Drop a load that a newer image or a hide overtook, or that another sync added.
        const latest = latestProjectRef.current.speakers.find((s) => s.id === layerId)
        if (!latest?.visible || (latest.cutoutUrl || latest.sourceImageUrl) !== imageSrc) return
        if (live.getObjects().some((o) => o.data?.layerId === layerId)) return
        // Auto-frame may have moved the speaker while the image decoded.
        const { transform } = latest
        img.set({
          data: { layerId, currentSrc: imageSrc, naturalWidth: img.width, naturalHeight: img.height },
          originX: 'center',
          originY: 'center',
          // Clicks on a cutout's transparent area reach whatever is visible below it.
          perPixelTargetFind: true,
          targetFindTolerance: 6,
          ...handleColors(),
          cornerSize: 12,
          transparentCorners: false,
          borderScaleFactor: 2,
        })
        placeImage(img, latest.crop, transform.x, transform.y, transform.scaleX, transform.scaleY, transform.rotation, !!transform.flipX)
        img.setCoords()
        clipToPanel(img, panelFor(latestProjectRef.current, layerId))
        live.add(img)
        reorderCanvasObjects(live, latestProjectRef.current.layerOrder)
        live.requestRenderAll()
      })
    }
  }

  // Helper function to sync text object
  function syncTextObject(canvas, textState, layerId) {
    let existing = canvas.getObjects().find((o) => o.data?.layerId === layerId)

    if (!textState.visible) {
      if (existing) canvas.remove(existing)
      return
    }

    const shadow = textState.shadowColor
      ? new fabric.Shadow({
          color: textState.shadowColor,
          blur: textState.shadowBlur || 10,
          offsetX: textState.shadowOffsetX || 3,
          offsetY: textState.shadowOffsetY || 5,
        })
      : null

    // State is immutable, so the same object means nothing about this headline changed.
    if (existing && existing.data.lastState === textState) return

    if (existing) {
      existing.data.lastState = textState
      // Written somewhere else meanwhile (the panel, Undo): the text in the picture lets go.
      if (existing.isEditing && existing.text !== textState.text) existing.exitEditing()
      existing.set({
        // An empty text still has a place to click, but not a space in the way of the writer.
        text: textState.text || (existing.isEditing ? '' : ' '),
        fontFamily: textState.fontFamily || 'Montserrat',
        fontSize: textState.fontSize || 64,
        lineHeight: textState.lineHeight ?? 1.16,
        fontWeight: textState.fontWeight || 'bold',
        fontStyle: textState.fontStyle || 'normal',
        textAlign: textState.textAlign || 'center',
        stroke: textState.strokeColor || '#000000',
        strokeWidth: textState.strokeWidth || 0,
        shadow: shadow,
        effects: effectsFromState(textState),
        left: textState.transform.x,
        top: textState.transform.y,
        scaleX: textState.transform.scaleX,
        scaleY: textState.transform.scaleY,
        angle: textState.transform.rotation,
        originX: 'center',
        originY: 'center',
      })
      applyTextColorEffects(existing, textState)
      existing.setCoords()
    } else {
      const textObj = new EffectText(textState.text || t('new.headlineEmpty'), {
        data: { layerId, lastState: textState },
        left: textState.transform.x,
        top: textState.transform.y,
        fontFamily: textState.fontFamily || 'Montserrat',
        fontSize: textState.fontSize || 64,
        lineHeight: textState.lineHeight ?? 1.16,
        fontWeight: textState.fontWeight || 'bold',
        fontStyle: textState.fontStyle || 'normal',
        textAlign: textState.textAlign || 'center',
        stroke: textState.strokeColor || '#000000',
        strokeWidth: textState.strokeWidth || 0,
        shadow: shadow,
        effects: effectsFromState(textState),
        scaleX: textState.transform.scaleX,
        scaleY: textState.transform.scaleY,
        angle: textState.transform.rotation,
        originX: 'center',
        originY: 'center',
        ...handleColors(),
        cornerSize: 12,
        transparentCorners: false,
      })
      applyTextColorEffects(textObj, textState)

      // Update text in project state on inline edit
      textObj.on('changed', () => {
        onUpdateTextLayer?.({ text: textObj.text }, layerId)
      })
      textObj.on('editing:exited', () => {
        if (!textObj.text) textObj.set({ text: ' ' })
      })

      canvas.add(textObj)
      reorderCanvasObjects(canvas, project.layerOrder)
    }

    // Web fonts load on demand. Until one has, Fabric measures and draws the fallback
    // and caches that, so a newly picked font didn't show until some other redraw.
    const family = textState.fontFamily || 'Montserrat'
    const fontSpec = `${textState.fontWeight || 'bold'} 64px "${family}"`
    webFontArrival(fontSpec)?.then(() => {
      const textObj = fabricCanvasRef.current?.getObjects().find((o) => o.data?.layerId === layerId)
      if (!textObj || textObj.fontFamily !== family) return
      fabric.cache.clearFontCache(family)
      textObj.initDimensions()
      applyTextColorEffects(textObj, textObj.data.lastState) // it may have been edited meanwhile
      textObj.setCoords()
      textObj.dirty = true
      fabricCanvasRef.current.requestRenderAll()
      reportSelectionRef.current() // its size changed, so the selection bar moves too
    })
  }

  // Elements (stickers): one object each, rebuilt from state on every sync.
  function syncStickerObjects(canvas, stickers) {
    const ids = new Set(stickers.map((s) => s.id))
    canvas
      .getObjects()
      .filter((o) => o.data?.layerId && isStickerLayer(o.data.layerId) && !ids.has(o.data.layerId))
      .forEach((o) => canvas.remove(o))
    for (const sticker of stickers) {
      let obj = canvas.getObjects().find((o) => o.data?.layerId === sticker.id)
      if (!sticker.visible) {
        if (obj) canvas.remove(obj)
        continue
      }
      if (!obj) {
        obj = new ElementObject({ data: { layerId: sticker.id } })
        canvas.add(obj)
      } else if (obj.sticker === sticker) {
        // Unchanged: re-setting would mark it dirty and redraw its cache on every edit.
        continue
      }
      obj.set(elementObjectProps(sticker))
      obj.setCoords()
    }
    // Labels use a web font; redraw once it has loaded.
    if (stickers.length) {
      webFontArrival('40px Anton')?.then(() => {
        fabricCanvasRef.current?.getObjects().forEach((o) => {
          if (isStickerLayer(o.data?.layerId || '')) o.dirty = true
        })
        fabricCanvasRef.current?.requestRenderAll()
      })
    }
  }

  // Bugs (logos): one image each. The image is reloaded only when its source changes;
  // the stored width/height become the object's scale.
  function syncBugObjects(canvas, bugs) {
    const ids = new Set(bugs.map((b) => b.id))
    canvas
      .getObjects()
      .filter((o) => o.data?.layerId && isBugLayer(o.data.layerId) && !ids.has(o.data.layerId))
      .forEach((o) => canvas.remove(o))
    for (const bug of bugs) {
      const existing = canvas.getObjects().find((o) => o.data?.layerId === bug.id)
      if (!bug.visible) {
        if (existing) canvas.remove(existing)
        continue
      }
      const place = (img) => {
        const { naturalWidth, naturalHeight } = img.data
        placeImage(img, bug.crop, bug.x, bug.y, bug.width / (naturalWidth || 1), bug.height / (naturalHeight || 1), bug.rotation, !!bug.flipX)
        img.set({
          opacity: bug.opacity,
          shadow: bug.shadow
            ? new fabric.Shadow({ color: 'rgba(0,0,0,0.6)', blur: 12, offsetX: 3, offsetY: 5 })
            : null,
        })
        img.setCoords()
      }
      if (existing && existing.data?.currentSrc === bug.imageUrl) {
        if (existing.data.lastState === bug) continue
        existing.data.lastState = bug
        place(existing)
        continue
      }
      if (existing) canvas.remove(existing)
      fabric.Image.fromURL(bug.imageUrl, { crossOrigin: 'anonymous' }).then((img) => {
        const live = fabricCanvasRef.current
        if (!live || live !== canvas) return
        // A sync that ran while this image loaded may already have added it.
        if (live.getObjects().some((o) => o.data?.layerId === bug.id)) return
        img.set({
          data: { layerId: bug.id, currentSrc: bug.imageUrl, lastState: bug, naturalWidth: img.width, naturalHeight: img.height },
          originX: 'center',
          originY: 'center',
          perPixelTargetFind: true,
          targetFindTolerance: 6,
          ...handleColors(),
          cornerSize: 12,
          transparentCorners: false,
        })
        place(img)
        live.add(img)
        reorderCanvasObjects(live, latestProjectRef.current.layerOrder)
        live.requestRenderAll()
      })
    }
  }

  // Graphics layer: one click-through object, redrawn from the project's decor settings.
  function syncDecorObject(canvas, decor) {
    let existing = canvas.getObjects().find((o) => o.data?.layerId === DECOR_LAYER_ID)
    if (!decor?.visible) {
      if (existing) canvas.remove(existing)
      return
    }
    if (!existing) {
      existing = new DecorLayer({ data: { layerId: DECOR_LAYER_ID } })
      canvas.add(existing)
    }
    existing.set({ decor })
  }

  // Reorder Fabric canvas objects based on layerOrder array
  const reorderCanvasObjects = (canvas, layerOrder) => {
    const objects = canvas.getObjects()
    withDecorLayer(layerOrder).forEach((layerId, targetIndex) => {
      const obj = objects.find((o) => o.data?.layerId === layerId)
      if (obj) {
        canvas.moveObjectTo(obj, targetIndex)
      }
    })
  }

  // 2. Sync Fabric objects with project state
  useEffect(() => {
    const canvas = fabricCanvasRef.current
    if (!canvas) return

    isUpdatingFromStateRef.current = true

    // Set background
    const bg = project.background
    latestBackgroundRef.current = bg
    // Gradient/solid fills are rebuilt only when they change, not on every unrelated edit.
    const fillKey = bg.type === 'gradient' && bg.gradient
      ? `g:${JSON.stringify(bg.gradient)}`
      : bg.type === 'solid' || !bg.imageUrl
        ? `s:${bg.color || '#111827'}`
        : null
    if (fillKey) {
      if (backgroundFillKeyRef.current !== fillKey || canvas.backgroundImage) {
        if (bg.type === 'gradient' && bg.gradient) {
          canvas.backgroundColor = new fabric.Gradient(gradientSpec(bg.gradient, canvasWidth, canvasHeight))
        } else {
          canvas.backgroundColor = bg.color || '#111827'
        }
        canvas.backgroundImage = null
        backgroundFillKeyRef.current = fillKey
      }
    } else {
      backgroundFillKeyRef.current = null
      syncBackgroundImage(canvas, bg)
    }
    syncVignette(canvas, bg.vignette || 0)

    // Helper to find existing object by layerId
    const findObj = (layerId) => canvas.getObjects().find((o) => o.data?.layerId === layerId)

    // Drop canvas objects for speakers that no longer exist (speaker count went down)
    const speakerIds = new Set(project.speakers.map((s) => s.id))
    canvas
      .getObjects()
      .filter((o) => o.data?.layerId && isSpeakerLayer(o.data.layerId) && !speakerIds.has(o.data.layerId))
      .forEach((o) => canvas.remove(o))

    for (const speaker of project.speakers) {
      syncSpeakerObject(canvas, speaker, speaker.id)
      const object = canvas.getObjects().find((o) => o.data?.layerId === speaker.id)
      if (object) clipToPanel(object, panelFor(project, speaker.id))
    }

    // Sync Text layer
    syncTextObject(canvas, project.text, 'text')
    const extraTexts = project.textLayers ?? []
    const extraTextIds = new Set(extraTexts.map((t) => t.id))
    canvas
      .getObjects()
      .filter((o) => o.data?.layerId && isExtraTextLayer(o.data.layerId) && !extraTextIds.has(o.data.layerId))
      .forEach((o) => canvas.remove(o))
    for (const extra of extraTexts) syncTextObject(canvas, extra, extra.id)
    syncBugObjects(canvas, project.bugs ?? [])
    syncDecorObject(canvas, project.decor)
    syncStickerObjects(canvas, project.stickers ?? [])

    // Reorder layers according to project.layerOrder
    reorderCanvasObjects(canvas, project.layerOrder)
    const vignette = canvas.getObjects().find((o) => o.data?.role === 'vignette')
    if (vignette) canvas.sendObjectToBack(vignette)

    // Handle active selection sync. Deselecting (Esc), or picking a layer with nothing to
    // grab on the canvas (the background), drops the canvas selection too.
    const targetObj = selectedLayer && findObj(selectedLayer)
    // Fabric makes a text unselectable while it is being written; it stays selected all the same.
    if (targetObj?.selectable || targetObj?.isEditing) {
      if (canvas.getActiveObject() !== targetObj) canvas.setActiveObject(targetObj)
    } else if (canvas.getActiveObject()) {
      canvas.discardActiveObject()
    }

    canvas.requestRenderAll()
    isUpdatingFromStateRef.current = false
    // Edits from the panel, the keys or undo move the object without a Fabric event.
    reportSelectionRef.current()
  }, [project, selectedLayer])

  // What Undo or Redo changed flashes once, where it is now. The boxes lie on the page, never in
  // the picture. After the sync above, so the objects are in their new places.
  useEffect(() => {
    const boxes = (flash?.layers ?? []).flatMap((id) => {
      if (id === 'background') return [{ left: 0, top: 0, right: canvasWidth, bottom: canvasHeight }]
      const object = fabricCanvasRef.current?.getObjects().find((o) => o.data?.layerId === id && o.visible)
      if (!object) return []
      const { left, top, width, height } = object.getBoundingRect()
      return [{ left: Math.max(0, left), top: Math.max(0, top), right: Math.min(canvasWidth, left + width), bottom: Math.min(canvasHeight, top + height) }]
    })
    flashRef.current.replaceChildren(...boxes.filter((b) => b.right > b.left && b.bottom > b.top).map((b) => {
      const box = document.createElement('div')
      box.className = 'flash absolute border-2 border-on-image outline-1 outline-(--on-image-halo)'
      box.style.inset = [b.top / canvasHeight, 1 - b.right / canvasWidth, 1 - b.bottom / canvasHeight, b.left / canvasWidth].map((share) => `${share * 100}%`).join(' ')
      box.addEventListener('animationend', () => box.remove())
      return box
    }))
    // Only a new flash; the picture's size is read as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flash])

  // Expose imperative API for exact project-sized export.
  useImperativeHandle(ref, () => ({
    /** The headline's box in canvas px (centre, size, rotation), or null when it's hidden. */
    getHeadlineBox: () => {
      const text = fabricCanvasRef.current?.getObjects().find((o) => o.data?.layerId === 'text')
      if (!text || !text.visible) return null
      return {
        x: text.left,
        y: text.top,
        width: text.getScaledWidth(),
        height: text.getScaledHeight(),
        rotation: text.angle || 0,
      }
    },
    /** Starts writing a text in the picture, all of it chosen, so the first key replaces it. */
    writeText: (layerId) => {
      const text = fabricCanvasRef.current?.getObjects().find((o) => o.data?.layerId === layerId)
      text?.enterEditing()
      text?.selectAll()
    },
    /** What pictureCheck.js needs to know, and the picture itself, twice as wide as it is listed. */
    measurePicture: () => {
      const canvas = fabricCanvasRef.current
      if (!canvas) return null
      const zoom = canvas.getZoom()
      const objects = canvas.getObjects()
      const small = (2 * LISTED_WIDTH) / canvasWidth
      const draw = (options) =>
        canvas.toCanvasElement(small / zoom, { width: canvasWidth * zoom, height: canvasHeight * zoom, ...options })
      const texts = objects
        .filter((o) => isTextLayer(o.data?.layerId || '') && o.text.trim())
        .map((o) => {
          const box = o.getBoundingRect()
          const { inks, edge, splash } = textColours(o.data.lastState)
          const below = new Set(objects.slice(0, objects.indexOf(o)))
          const under = draw({ filter: (other) => below.has(other) })
          const left = Math.min(Math.max(0, Math.floor(box.left * small)), under.width - 1)
          const top = Math.min(Math.max(0, Math.floor(box.top * small)), under.height - 1)
          const width = Math.max(1, Math.min(under.width - left, Math.ceil(box.width * small)))
          const height = Math.max(1, Math.min(under.height - top, Math.ceil(box.height * small)))
          const behind = splash ? [...splash, 255] : under.getContext('2d').getImageData(left, top, width, height).data
          return { layerId: o.data.layerId, box, letterSize: o.fontSize * Math.abs(o.scaleY), readable: readable({ inks, edge, behind }) }
        })
      // The largest file is 1.5 times the canvas.
      const enlarged = (o) => Math.max(Math.abs(o.scaleX), Math.abs(o.scaleY)) * 1.5
      const images = objects
        .filter((o) => isSpeakerLayer(o.data?.layerId || '') || isBugLayer(o.data?.layerId || ''))
        .map((o) => ({ layerId: o.data.layerId, enlarged: enlarged(o) }))
      // A photo blurred on purpose is not too soft.
      const photo = canvas.backgroundImage
      if (photo && !latestBackgroundRef.current.imageBlur) images.push({ layerId: 'background', enlarged: enlarged(photo) })
      return { texts, images, picture: draw().toDataURL() }
    },
    /** A text's box in canvas px, square with the picture, or null when it is hidden. */
    getTextBounds: (layerId) => fabricCanvasRef.current?.getObjects().find((o) => o.data?.layerId === layerId)?.getBoundingRect() ?? null,
    exportThumbnail: ({ format = 'jpeg', quality = 0.92, filename, scale = 1, askReplace }) => {
      const canvas = fabricCanvasRef.current
      if (!canvas) return null

      // Deselect before export
      canvas.discardActiveObject()
      canvas.renderAll()

      // Compensate for the editor zoom, then apply the requested output scale.
      const currentZoom = canvas.getZoom()
      const multiplier = (1 / currentZoom) * scale

      const dataUrl = canvas.toDataURL({
        format: format === 'png' ? 'png' : 'jpeg',
        quality: format === 'png' ? 1.0 : quality,
        multiplier: multiplier,
        // The zoom is a fraction, so the product lands just under the whole pixel and the canvas
        // cuts it down: 1919 for 1920. Half a pixel more is cut back to the right size.
        width: (canvasWidth * scale + 0.5) / multiplier,
        height: (canvasHeight * scale + 0.5) / multiplier,
      })

      return saveExportedImage(dataUrl, filename, { askReplace })
    },
  }))

  return (
    <div className="w-full h-full min-h-0 flex items-center justify-center">
      <div ref={fitRef} className="w-full h-full min-h-0 flex items-center justify-center">
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-md bg-surface-sunken flex items-center justify-center"
          style={{ aspectRatio, maxHeight: '100%', maxWidth: '100%' }}
        >
          <canvas ref={canvasElRef} />
          <div ref={flashRef} data-flashes className="absolute inset-0 z-10 pointer-events-none" />
          {/* Lies on the page, over the canvas, so it is never in the exported file. */}
          {safeAreas && coveredAreas({ width: canvasWidth, height: canvasHeight }).map((area) => (
            <div
              key={area.id}
              data-safe-area={area.id}
              className="absolute pointer-events-none bg-surface-scrim outline-1 -outline-offset-1 outline-dashed outline-on-image"
              style={{
                left: `${(area.left / canvasWidth) * 100}%`,
                top: `${(area.top / canvasHeight) * 100}%`,
                width: `${(area.width / canvasWidth) * 100}%`,
                height: `${(area.height / canvasHeight) * 100}%`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export default ThumbnailStudioCanvas
