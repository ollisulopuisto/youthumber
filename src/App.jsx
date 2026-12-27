import { lazy, Suspense, useState, useRef, useEffect, useCallback } from 'react'
import { useUndoableState } from './hooks/useUndoableState'
import { useStableCallback } from './hooks/useStableCallback'
import { useAutosaveProject } from './hooks/useAutosaveProject'
import { describeSaveError, flushAndStartNewProject } from './modules/thumbnail/newProject'
import Toasts from './components/Toasts'
import { showError, showToast, dismissToast } from './services/toasts'
import Toolbar from './components/ThumbnailEditor/Toolbar'
import ThumbnailStudioCanvas from './components/ThumbnailEditor/ThumbnailStudioCanvas'
import LayersPanel from './components/ThumbnailEditor/LayersPanel'
import PropertiesPanel from './components/ThumbnailEditor/PropertiesPanel'
import SpeakerSlotsPanel from './components/ThumbnailEditor/SpeakerSlotsPanel'
const ProjectGalleryModal = lazy(() => import('./components/ThumbnailEditor/ProjectGalleryModal'))
const ShowPresetModal = lazy(() => import('./components/ThumbnailEditor/ShowPresetModal'))
const ElementPickerModal = lazy(() => import('./components/ThumbnailEditor/ElementPickerModal'))
const MaskBrushModal = lazy(() => import('./components/ThumbnailEditor/MaskBrushModal'))
const PictureCheckModal = lazy(() => import('./components/ThumbnailEditor/PictureCheckModal'))
const ShortcutsModal = lazy(() => import('./components/ThumbnailEditor/ShortcutsModal'))
const WhatsNewModal = lazy(() => import('./components/ThumbnailEditor/WhatsNewModal'))
const VideoScanModal = lazy(() => import('./components/ThumbnailEditor/VideoScanModal'))
import { findElement } from './data/elements'
import { fitElementToBox, goesBehindText, newSticker } from './modules/thumbnail/elementFit'
import { applyShowPresetToProject } from './modules/shows/showPreferences'
import { createExportFilename } from './modules/thumbnail/exportFilename'
import { SEEN_KEY, currentVersion, shippedEntries, unseenEntries } from './modules/whatsnew/whatsnew'
import { isTypingTarget, matchShortcut } from './modules/shortcuts/shortcuts'
import { stepChange } from './modules/thumbnail/stepChange'
import { barCommands, commandForId, commandForShortcut, isCommandEnabled, layerLabel } from './modules/commands/commands'
import { installNativeMenusWhenReady } from './services/nativeMenu'
import { isDesktopVideoScanAvailable } from './services/videoScan'
import CommandPalette from './components/ThumbnailEditor/CommandPalette'
import ExportPromptModal from './components/ThumbnailEditor/ExportPromptModal'
import { createDropTargetMemory, speakerIdAt } from './modules/video/dropTarget'
import VideoDropFeedback from './components/ThumbnailEditor/VideoDropFeedback'
import SelectionActionBar from './components/ThumbnailEditor/SelectionActionBar'
import ContextMenu from './components/ThumbnailEditor/ContextMenu'

import {
  createDefaultProject,
  getSpeaker,
  currentLayout,
  slotFrameFor,
  isSpeakerLayer,
  setSpeakerSource,
  setSpeakerCutout,
  activeMaskUrl,
  autoPlaceSpeaker,
  placeSpeakerByHand,
  placementStillWanted,
  setSpeakerCrop,
  updateSpeakerMaskOptions,
  setSpeakerManualMask,
  setSpeakerManualMaskEnabled,
  activeManualMaskUrl,
  toggleSpeakerVisibility,
  setLayerName,
  reframeTargets,
  clearSpeakerImage,
  renameSpeaker,
  setSpeakerCount,
  moveSpeaker,
  applyLayout,
  setBackgroundImage,
  updateBackground,
  updateTextLayer,
  createTextLayer,
  addTextLayer,
  duplicateTextLayer,
  removeTextLayer,
  nudgeLayer,
  newTextLayerId,
  isTextLayer,
  speakerLabel,
  isExtraTextLayer,
  isBugLayer,
  createBug,
  addBug,
  updateBug,
  removeBug,
  updateDecor,
  reorderLayers,
  isStickerLayer,
  newStickerId,
  addSticker,
  updateSticker,
  removeSticker,
  setStickerBehindText,
  switchProjectToPortrait,
  switchProjectToLandscape,
} from './modules/thumbnail/thumbnailState'

import {
  saveProjectToStorage,
  loadProjectFromStorage,
  listStoredProjects,
} from './modules/thumbnail/thumbnailStorage'

import { backgroundRemover } from './services/background-removal'
import { compositeFromDataUrls } from './services/background-removal/composite'
import {
  autoFrameSpeaker,
  computeCutoutBBox,
  computeFrameTransform,
  computePersonFrame,
} from './modules/thumbnail/autoFrame'
import { fitInside } from './modules/thumbnail/pictureCheck'
import { matchHeadSizes, measurementsStillValid } from './modules/thumbnail/headSize'
import { measureSpeakerFace } from './modules/thumbnail/speakerFace'
import { t, useLanguage } from './i18n/i18n'
import SettingsView from './components/SettingsView'

const MAX_BUG_SIDE = 600

/** Reads a logo file into a PNG data URL no larger than MAX_BUG_SIDE, so projects stay small. */
const loadBugImage = (file) =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const shrink = Math.min(1, MAX_BUG_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * shrink))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * shrink))
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(objectUrl)
      resolve({ url: canvas.toDataURL('image/png'), width: img.naturalWidth, height: img.naturalHeight })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error(t('app.badImage')))
    }
    img.src = objectUrl
  })

/** Restores the last modified project (or starts a new one) before showing the editor. */
const SAFE_AREAS_KEY = 'safe-areas'

function App() {
  const [initialProject, setInitialProject] = useState(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [latest] = await listStoredProjects()
      const loaded = latest ? await loadProjectFromStorage(latest.id) : null
      if (!cancelled) setInitialProject(loaded ?? createDefaultProject(t('app.title')))
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return initialProject ? <Editor initialProject={initialProject} /> : null
}

/** After an upgrade, once: what's new since the version last shown. No stored version means
 * this feature's first run: the current version's notes, not the whole history. The seen
 * marker moves only once the sheet is shown. */
function newsSinceLastTime() {
  try {
    const entries = shippedEntries()
    const version = currentVersion(entries)
    if (!version) return null
    const seen = localStorage.getItem(SEEN_KEY) || ''
    const toShow = seen ? unseenEntries(entries, seen) : entries.slice(0, 1)
    return toShow.length ? { version, entries: toShow } : null
  } catch {
    return null // no changelog shipped: nothing to tell
  }
}

function Editor({ initialProject }) {
  const { value: project, getValue: getProject, setValue: setProject, beginWork, undo, redo, canUndo, canRedo, historyHead, historyTips, gotoHistory } = useUndoableState(initialProject)

  const [selectedLayer, setSelectedLayer] = useState('text')
  const [showProjectsModal, setShowProjectsModal] = useState(false)
  const [showShowsModal, setShowShowsModal] = useState(false)
  const [showElementPicker, setShowElementPicker] = useState(false)
  const [maskBrushSlot, setMaskBrushSlot] = useState(null)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showCheck, setShowCheck] = useState(false)
  const [safeAreas, setSafeAreas] = useState(() => {
    try {
      return localStorage.getItem(SAFE_AREAS_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [whatsNew, setWhatsNew] = useState(newsSinceLastTime) // { version, entries } while the sheet is open
  const [showPalette, setShowPalette] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  useLanguage() // every word below follows it
  // The app owns the video-scan modal so the toolbar button, the File menu, the
  // speaker cards and a dropped video file all open the same one. Value:
  // { targetSpeakerId: string|null, initialPath?: string }.
  const [videoScan, setVideoScan] = useState(undefined)
  const [lastVideoScan, setLastVideoScan] = useState(null) // { path, people } - reused across slots
  const closeSettings = useCallback(() => setShowSettings(false), [])
  const closePalette = useCallback(() => setShowPalette(false), [])
  const [exportSettings, setExportSettings] = useState({ format: 'jpeg', resolution: 'fullhd' })
  const canvasRef = useRef(null)
  const canvasAreaRef = useRef(null)
  const [selectionRect, setSelectionRect] = useState(null)
  // The export's question for the user: { kind: 'exists', path, resolve } or { kind: 'error', message }.
  const [exportPrompt, setExportPrompt] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)
  const closeContextMenu = useCallback(() => setContextMenu(null), [])
  const [saveStatus, setSaveStatus] = useState('idle') // idle | saving | saved

  // Auto-save project changes to local storage
  useAutosaveProject(project, getProject)

  // "Saved ✓" is a transient confirmation; go back to "Save" after a moment.
  useEffect(() => {
    if (saveStatus !== 'saved') return undefined
    const timer = setTimeout(() => setSaveStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [saveStatus])

  // Handlers for Project & Templates
  const handleUpdateProjectName = (name) => {
    setProject((prev) => ({ ...prev, name, updatedAt: new Date().toISOString() }))
  }

  /** Re-runs auto-frame for every speaker with a cutout, aiming at their slot in `next`. */
  const reframeSpeakers = async (next, onlyIds) => {
    const amend = beginWork()
    for (const speaker of next.speakers) {
      if (!speaker.cutoutUrl) continue
      if (onlyIds && !onlyIds.includes(speaker.id)) continue
      const frame = slotFrameFor(next, speaker.id)
      if (!frame) continue
      try {
        const transform = await autoFrameSpeaker(speaker.cutoutUrl, frame)
        if (transform) {
          amend((value) =>
            placementStillWanted(next, value, speaker.id) ? autoPlaceSpeaker(value, speaker.id, transform) : value
          )
        }
      } catch (err) {
        console.warn('Auto-frame failed:', err)
      }
    }
  }

  /** Applies a change that moves speakers between slots, then re-frames their cutouts. */
  const applyAndReframe = (change, speakerId) => {
    const next = change(project)
    if (next === project) return
    setProject(next)
    reframeSpeakers(next, speakerId ? reframeTargets(project, next, speakerId) : undefined)
  }

  // Undo, Redo and a deletion say what they did, with the way back in the message. The offer
  // stands until the next change: after that, Undo would take back something else.
  const [flash, setFlash] = useState(null) // { step, layers }: what Undo or Redo just changed
  const stepOfferRef = useRef(null)
  const moment = `${project.id} ${historyHead}`
  useEffect(() => {
    const offer = stepOfferRef.current
    if (!offer) return
    if (!offer.moment) offer.moment = moment
    else if (offer.moment !== moment) {
      dismissToast(offer.toast)
      stepOfferRef.current = null
    }
  }, [moment])
  const offerStep = (message, action) => {
    stepOfferRef.current = { toast: showToast(message, { action, key: 'step' }) }
  }

  const takeStep = (move, isUndo) => {
    const from = getProject()
    move()
    const to = getProject()
    if (from === to) return
    const { what, layers } = isUndo ? stepChange(to, from) : stepChange(from, to)
    setFlash((last) => ({ step: (last?.step ?? 0) + 1, layers }))
    if (isUndo) offerStep(t('app.undid', { what }), { label: t('cmd.redo'), run: handleRedo })
    else offerStep(t('app.redid', { what }), { label: t('common.undo'), run: handleUndo })
  }
  function handleUndo() {
    takeStep(undo, true)
  }
  function handleRedo() {
    takeStep(redo, false)
  }
  const offerDeleted = (message) => offerStep(message, { label: t('common.undo'), run: handleUndo })
  const deletedLayer = (layerId) => offerDeleted(t('common.deleted', { name: layerLabel(layerId, project) }))

  const handleSelectLayout = (layout) => {
    applyAndReframe((prev) => applyLayout(prev, layout))
  }

  const handleApplyShowPreset = (showPreset) => {
    setProject((prev) => applyShowPresetToProject(prev, showPreset))
  }

  const handleSetSpeakerCount = (count) => {
    const dropped = project.speakers.slice(count).filter((s) => s.sourceImageUrl)
    if (dropped.some((s) => s.id === selectedLayer)) setSelectedLayer(null)
    const before = historyHead
    applyAndReframe((prev) => setSpeakerCount(prev, count))
    if (dropped.length) {
      // Back to the moment before, whatever auto-frame has moved since; later edits stay in
      // their own branch of the history.
      const back = { label: t('common.undo'), run: () => gotoHistory(before) }
      showToast(t('app.speakersRemoved', { names: dropped.map((s) => s.name).join(', ') }), { action: back, key: 'step' })
      stepOfferRef.current = null
    }
  }

  const handleMoveSpeaker = (speakerId, delta) => {
    applyAndReframe((prev) => moveSpeaker(prev, speakerId, delta))
  }

  const handleRenameSpeaker = (speakerId, name) => {
    setProject((prev) => renameSpeaker(prev, speakerId, name))
  }

  const handleSaveProject = async () => {
    setSaveStatus('saving')
    try {
      await saveProjectToStorage(project)
      setSaveStatus('saved')
    } catch (err) {
      setSaveStatus('idle')
      showError(t('app.saveFailed', { error: err.message }))
    }
  }

  const handleExport = async () => {
    if (!canvasRef.current) return
    const { format, resolution } = exportSettings
    const quality = 0.95
    const scale = resolution === 'fullhd' ? 1.5 : 1
    const exportWidth = Math.round(project.canvas.width * scale)
    const exportHeight = Math.round(project.canvas.height * scale)
    try {
      const result = await canvasRef.current.exportThumbnail({
        format,
        quality,
        scale,
        filename: createExportFilename(project, exportWidth, exportHeight, format),
        askReplace: (path) => new Promise((resolve) => setExportPrompt({ kind: 'exists', path, resolve })),
      })
      if (result?.savedPath) showToast(t('app.exported', { path: result.savedPath }))
    } catch (err) {
      setExportPrompt({ kind: 'error', message: err.message })
    }
  }

  const answerExportPrompt = useCallback((choice) => {
    setExportPrompt((prompt) => {
      prompt?.resolve?.(choice)
      return null
    })
  }, [])

  // Speaker Actions
  // Where a hand-placed speaker stood when their photo was replaced, so the new photo's
  // person can take over the spot once its background is removed: slotId -> { sourceUrl, slot, frame }.
  const heldPlacesRef = useRef(new Map())

  const holdPlace = (slotId, sourceUrl) => {
    const old = getSpeaker(project, slotId)
    const slot = slotFrameFor(project, slotId)
    const held = heldPlacesRef.current.get(slotId)
    heldPlacesRef.current.delete(slotId)
    if (old?.placedByHand && old.cutoutUrl) {
      const frame = computeCutoutBBox(old.cutoutUrl)
        .then((bbox) => bbox && computePersonFrame(bbox, old.transform))
        .catch(() => null)
      heldPlacesRef.current.set(slotId, { sourceUrl, slot, frame })
    } else if (held && held.sourceUrl === old?.sourceImageUrl) {
      // Replaced again before the background was removed: the place is still held.
      heldPlacesRef.current.set(slotId, { ...held, sourceUrl })
    }
  }

  const handleUploadSpeakerSource = (slotId, sourceUrl, metadata) => {
    holdPlace(slotId, sourceUrl)
    applyAndReframe((prev) => {
      const withSource = setSpeakerSource(prev, slotId, sourceUrl)
      if (!metadata?.fromVideo) return withSource
      return metadata.height > metadata.width
        ? switchProjectToPortrait(withSource)
        : switchProjectToLandscape(withSource)
    }, slotId)
    setSelectedLayer(slotId)
  }

  // Backgrounds being removed: speaker id -> { sourceUrl, progress, status }. Kept out of the
  // project, where each step of the progress would be saved and be something to undo.
  const [removals, setRemovals] = useState({})
  const removalOf = (speaker) => {
    const removal = speaker && removals[speaker.id]
    return removal?.sourceUrl === speaker?.sourceImageUrl ? removal : undefined
  }
  const isRemoving = (id) => !!removalOf(getSpeaker(project, id))

  const handleTriggerRemoveBackground = async (slotId) => {
    const speaker = getSpeaker(project, slotId)
    if (!speaker?.sourceImageUrl) return
    const sourceUrl = speaker.sourceImageUrl
    /** Changes this run's entry, unless a newer photo's run has taken its place. */
    const setRemoval = (entry) =>
      setRemovals((prev) => (prev[slotId]?.sourceUrl === sourceUrl ? { ...prev, [slotId]: entry } : prev))
    setRemovals((prev) => ({ ...prev, [slotId]: { sourceUrl, progress: 5, status: t('app.removerStarting') } }))

    try {
      const result = await backgroundRemover.remove(sourceUrl, {
        onProgress: (progress, status) => setRemoval({ sourceUrl, progress, status }),
      })

      let cutoutUrl = result.image
      const maskUrl = result.mask
      const objectsMaskUrl = result.objectsMask ?? null
      const manualMaskUrl = activeManualMaskUrl(speaker)
      const useObjects = speaker.maskOptions?.keepObjects && objectsMaskUrl
      if (useObjects || manualMaskUrl) {
        // Hand-painted corrections survive a new run, so the fresh mask gets them laid over it.
        cutoutUrl = await compositeFromDataUrls(
          sourceUrl,
          useObjects ? objectsMaskUrl : maskUrl,
          { feather: 0, threshold: 0, opacity: 1, ...speaker.maskOptions },
          manualMaskUrl
        )
      }

      // Another photo was chosen meanwhile: this cutout is not of the person in it.
      if (getSpeaker(getProject(), slotId)?.sourceImageUrl !== sourceUrl) return
      setProject((prev) =>
        setSpeakerCutout(
          prev,
          slotId,
          cutoutUrl,
          maskUrl,
          result.metadata?.backendId || backgroundRemover.id,
          objectsMaskUrl
        )
      )

      setRemoval(undefined)
      await placeAfterRemoval(slotId, cutoutUrl)
    } catch (err) {
      console.error('Background removal failed:', err)
      showError(t('app.removalFailed', { error: err.message }))
    } finally {
      setRemoval(undefined)
    }
  }

  /** Finds a fresh cutout its spot: the user's own if they chose one, else auto-frame. */
  const placeAfterRemoval = async (slotId, cutoutUrl) => {
    const snapshot = getProject()
    const amend = beginWork()
    const speaker = getSpeaker(snapshot, slotId)
    const held = heldPlacesRef.current.get(slotId)
    const letGo = () => {
      if (heldPlacesRef.current.get(slotId) === held) heldPlacesRef.current.delete(slotId)
    }
    if (!speaker || speaker.placedByHand) return letGo()
    // A layout change since then gave the speaker a new slot, so the old spot no longer applies.
    if (held?.sourceUrl === speaker.sourceImageUrl && held?.slot === slotFrameFor(snapshot, slotId)) {
      const [frame, bbox] = await Promise.all([held.frame, computeCutoutBBox(cutoutUrl).catch(() => null)])
      // The remover ran again meanwhile: that run places its own cutout, in the same held place.
      if (getSpeaker(getProject(), slotId)?.cutoutUrl !== speaker.cutoutUrl) return
      letGo()
      const transform = frame && bbox && computeFrameTransform(bbox, frame, speaker.transform)
      if (transform) {
        amend((value) =>
          placementStillWanted(snapshot, value, slotId) ? placeSpeakerByHand(value, slotId, transform) : value
        )
        return
      }
    }
    letGo()
    // The wait above may have let the user move the speaker.
    if (placementStillWanted(snapshot, getProject(), slotId)) await handleAutoFrameSpeaker(slotId, amend)
  }

  /** `apply` puts the new place in the project: as a step of its own unless told otherwise. */
  const handleAutoFrameSpeaker = async (slotId, apply = setProject) => {
    const snapshot = getProject()
    const cutoutUrl = getSpeaker(snapshot, slotId)?.cutoutUrl
    const frame = slotFrameFor(snapshot, slotId)
    if (!cutoutUrl || !frame) return
    try {
      const transform = await autoFrameSpeaker(cutoutUrl, frame)
      if (transform) {
        apply((value) =>
          placementStillWanted(snapshot, value, slotId) ? autoPlaceSpeaker(value, slotId, transform) : value
        )
      }
    } catch (err) {
      console.warn('Auto-frame failed:', err)
    }
  }

  /** Scales every speaker so their heads end up the same size, each head staying put. */
  const handleMatchHeadSizes = async (referenceId) => {
    const snapshot = project
    const candidates = project.speakers.filter((s) => s.sourceImageUrl && s.visible !== false)
    try {
      const measured = await Promise.all(
        candidates.map(async (speaker) => {
          const found = await measureSpeakerFace(speaker)
          return found
            ? { id: speaker.id, transform: speaker.transform, imageSize: found.imageSize, face: found.face }
            : { id: speaker.id, face: null }
        })
      )
      const { transforms } = matchHeadSizes(measured, { referenceId })
      const ids = Object.keys(transforms)
      if (ids.length < 2) {
        showError(t('app.noFaces'))
        return
      }
      // Detection takes a while; if anything about these speakers changed meanwhile, the
      // result is stale and applying it would overwrite the newer edit.
      if (!measurementsStillValid(snapshot, getProject(), measured.map((m) => m.id))) {
        showError(t('app.facesStale'))
        return
      }
      setProject((prev) => ids.reduce((acc, id) => placeSpeakerByHand(acc, id, transforms[id]), prev))
      const missed = measured.filter((m) => !m.face).length
      if (missed) showToast(t('app.facesMissed', { count: missed }))
    } catch (err) {
      showError(err.message)
    }
  }

  const handleRemoveSpeaker = (slotId) => {
    setProject((prev) => clearSpeakerImage(prev, slotId))
    offerDeleted(t('app.photoDeleted', { name: getSpeaker(project, slotId)?.name }))
  }

  const handleUpdateSpeakerTransform = useCallback((slotId, transform) => {
    setProject((prev) => placeSpeakerByHand(prev, slotId, transform))
  }, [])

  const handleSetSpeakerCrop = useCallback((slotId, crop) => {
    setProject((prev) => setSpeakerCrop(prev, slotId, crop))
  }, [])

  const handleResetSpeakerTransform = (slotId) => {
    const index = project.speakers.findIndex((s) => s.id === slotId)
    const slot = currentLayout(project).slots[index]
    if (!slot) return
    setProject((prev) => autoPlaceSpeaker(prev, slotId, { ...slot.transform }))
  }

  // Mask sliders fire on every pixel of a drag, and each recomposite decodes, masks and
  // re-encodes the full-size photo on the main thread. Run at most one per speaker; if the
  // options change meanwhile, run once more with the latest ones when it finishes. Results
  // land in order, so a slow early composite can't overwrite the final slider position. Each
  // goes into the undo steps whose sliders it was made for.
  const maskJobs = useRef(new Map()) // slotId -> { dirty }

  const recompositeSpeakerCutout = useCallback(
    async (slotId) => {
      const running = maskJobs.current.get(slotId)
      if (running) {
        running.dirty = true
        return
      }
      const job = { dirty: true }
      maskJobs.current.set(slotId, job)
      const amend = beginWork()
      try {
        while (job.dirty) {
          job.dirty = false
          const speaker = getSpeaker(getProject(), slotId)
          if (!speaker?.sourceImageUrl || !speaker?.maskUrl) break
          const options = { feather: 0, threshold: 0, opacity: 1, ...speaker.maskOptions }
          try {
            const newCutoutUrl = await compositeFromDataUrls(
              speaker.sourceImageUrl,
              activeMaskUrl({ ...speaker, maskOptions: options }),
              options,
              activeManualMaskUrl(speaker)
            )
            amend((value, isShown) => {
              const now = getSpeaker(value, slotId)
              const samePicture =
                now?.sourceImageUrl === speaker.sourceImageUrl &&
                now.maskUrl === speaker.maskUrl &&
                activeManualMaskUrl(now) === activeManualMaskUrl(speaker)
              // While the slider moves on, the picture follows a step behind.
              const wanted = samePicture && (isShown || now.maskOptions === speaker.maskOptions)
              return wanted ? setSpeakerCutout(value, slotId, newCutoutUrl, speaker.maskUrl, speaker.removerId) : value
            })
          } catch (err) {
            console.warn('Live mask recompositing error:', err)
          }
        }
      } finally {
        maskJobs.current.delete(slotId)
      }
    },
    [getProject, beginWork]
  )

  const handleUpdateSpeakerMaskOptions = useCallback(
    (slotId, newOptions) => {
      setProject((prev) => updateSpeakerMaskOptions(prev, slotId, newOptions))
      recompositeSpeakerCutout(slotId)
    },
    [setProject, recompositeSpeakerCutout]
  )

  const handleApplyManualMask = useCallback(
    (slotId, url) => {
      setProject((prev) => setSpeakerManualMask(prev, slotId, url))
      setMaskBrushSlot(null)
      recompositeSpeakerCutout(slotId)
    },
    [setProject, recompositeSpeakerCutout]
  )

  const handleToggleManualMask = useCallback(
    (slotId, enabled) => {
      setProject((prev) => setSpeakerManualMaskEnabled(prev, slotId, enabled))
      recompositeSpeakerCutout(slotId)
    },
    [setProject, recompositeSpeakerCutout]
  )

  // Background Actions
  const handleUploadBackgroundImage = (imageUrl) => {
    setProject((prev) => setBackgroundImage(prev, imageUrl))
    setSelectedLayer('background')
  }

  const handleClearBackgroundImage = () => {
    setProject((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      background: {
        ...prev.background,
        type: 'solid',
        imageUrl: null,
        gradient: null,
      },
    }))
  }

  const handleUpdateBackground = (updates) => {
    setProject((prev) => updateBackground(prev, updates))
  }

  // Text Actions
  const handleUpdateText = useCallback((updates, layerId = 'text') => {
    setProject((prev) => updateTextLayer(prev, updates, layerId))
  }, [])

  const handleAddText = () => {
    const layer = createTextLayer(project)
    setProject((prev) => addTextLayer(prev, layer))
    setSelectedLayer(layer.id)
  }

  const handleDuplicateText = (layerId) => {
    const id = newTextLayerId()
    setProject((prev) => duplicateTextLayer(prev, layerId, id))
    setSelectedLayer(id)
  }

  const handleRemoveText = (layerId) => {
    setProject((prev) => removeTextLayer(prev, layerId))
    deletedLayer(layerId)
    setSelectedLayer(null)
  }

  // Bugs (logos)
  const handleAddBug = async (file) => {
    try {
      const { url, width, height } = await loadBugImage(file)
      const bug = createBug(project, url, file.name.replace(/\.[^.]+$/, '') || t('common.logo'), width, height)
      setProject((prev) => addBug(prev, bug))
      setSelectedLayer(bug.id)
    } catch (err) {
      showError(err.message)
    }
  }

  const handleUpdateBug = useCallback((bugId, updates) => {
    setProject((prev) => updateBug(prev, bugId, updates))
  }, [])

  const handleRemoveBug = (bugId) => {
    setProject((prev) => removeBug(prev, bugId))
    deletedLayer(bugId)
    setSelectedLayer(null)
  }

  const handleDuplicateBug = (bugId) => {
    const original = project.bugs?.find((b) => b.id === bugId)
    if (!original) return
    const copy = { ...original, id: `bug_${Math.random().toString(36).slice(2, 9)}`, x: original.x - 30, y: original.y - 30 }
    setProject((prev) => {
      const next = addBug(prev, copy)
      const order = next.layerOrder.filter((id) => id !== copy.id)
      order.splice(order.indexOf(bugId) + 1, 0, copy.id)
      return reorderLayers(next, order)
    })
    setSelectedLayer(copy.id)
  }

  const handleUpdateDecor = useCallback((updates) => {
    setProject((prev) => updateDecor(prev, updates))
  }, [])

  // Elements (stickers)
  const headlineBox = () => (project.text.visible ? canvasRef.current?.getHeadlineBox?.() : null)

  const handleAddElement = (elementId) => {
    const spec = findElement(elementId)
    if (!spec) return
    const sticker = newSticker(spec, newStickerId(), spec.fit ? headlineBox() : null)
    setProject((prev) => addSticker(prev, sticker, goesBehindText(spec)))
    setSelectedLayer(sticker.id)
    setShowElementPicker(false)
  }

  const handleUpdateSticker = useCallback((stickerId, updates) => {
    setProject((prev) => updateSticker(prev, stickerId, updates))
  }, [])

  const handleRemoveSticker = (stickerId) => {
    setProject((prev) => removeSticker(prev, stickerId))
    deletedLayer(stickerId)
    setSelectedLayer(null)
  }

  const handleDuplicateSticker = (stickerId) => {
    const original = project.stickers?.find((s) => s.id === stickerId)
    if (!original) return
    const copy = { ...original, id: newStickerId(), x: original.x + 30, y: original.y + 30 }
    setProject((prev) => {
      const next = addSticker(prev, copy)
      // Right above the original, not on top of everything.
      const order = next.layerOrder.filter((id) => id !== copy.id)
      order.splice(order.indexOf(stickerId) + 1, 0, copy.id)
      return reorderLayers(next, order)
    })
    setSelectedLayer(copy.id)
  }

  const handleFitSticker = (stickerId) => {
    const sticker = project.stickers?.find((s) => s.id === stickerId)
    const spec = sticker && findElement(sticker.elementId)
    const placement = spec && fitElementToBox(spec, headlineBox())
    if (placement) handleUpdateSticker(stickerId, placement)
  }

  const handleFitInside = (layerId) => {
    const box = canvasRef.current?.getTextBounds?.(layerId)
    const fit = box && fitInside(box, project.canvas)
    if (!fit) return
    const { transform } = layerId === 'text' ? project.text : project.textLayers.find((layer) => layer.id === layerId)
    handleUpdateText(
      {
        transform: {
          ...transform,
          x: Math.round(transform.x + fit.dx),
          y: Math.round(transform.y + fit.dy),
          scaleX: Number((transform.scaleX * fit.scale).toFixed(3)),
          scaleY: Number((transform.scaleY * fit.scale).toFixed(3)),
        },
      },
      layerId
    )
  }

  const measurePicture = useCallback(() => canvasRef.current?.measurePicture() ?? null, [])
  const closeCheck = useCallback(() => setShowCheck(false), [])
  const handleToggleSafeAreas = () => {
    setSafeAreas(!safeAreas)
    try {
      localStorage.setItem(SAFE_AREAS_KEY, String(!safeAreas))
    } catch {
      /* storage full or blocked: off again at the next launch */
    }
  }

  const handleStickerBehindText = (stickerId, behind) => {
    setProject((prev) => setStickerBehindText(prev, stickerId, behind))
  }

  // Stable identities for the memoised speaker cards, so editing text, stickers or the
  // background doesn't re-render every card on each keystroke or slider tick.
  const speakerCardHandlers = {
    onUploadSpeakerSource: useStableCallback(handleUploadSpeakerSource),
    onTriggerRemoveBackground: useStableCallback(handleTriggerRemoveBackground),
    onAutoFrameSpeaker: useStableCallback(handleAutoFrameSpeaker),
    onRemoveSpeaker: useStableCallback(handleRemoveSpeaker),
    onRenameSpeaker: useStableCallback(handleRenameSpeaker),
    onMoveSpeaker: useStableCallback(handleMoveSpeaker),
  }

  // Layer Actions
  const handleReorderLayers = (newOrder) => {
    setProject((prev) => reorderLayers(prev, newOrder))
  }

  const handleRenameLayer = (layerId, name) => {
    setProject((prev) =>
      isSpeakerLayer(layerId) ? renameSpeaker(prev, layerId, name) : setLayerName(prev, layerId, name)
    )
  }

  const handleToggleVisibility = (layerId) => {
    if (isSpeakerLayer(layerId)) {
      setProject((prev) => toggleSpeakerVisibility(prev, layerId))
    } else if (layerId === 'text') {
      setProject((prev) => updateTextLayer(prev, { visible: !prev.text.visible }))
    } else if (isTextLayer(layerId)) {
      setProject((prev) => {
        const layer = prev.textLayers?.find((t) => t.id === layerId)
        return layer ? updateTextLayer(prev, { visible: !layer.visible }, layerId) : prev
      })
    } else if (isBugLayer(layerId)) {
      setProject((prev) => {
        const bug = prev.bugs?.find((b) => b.id === layerId)
        return bug ? updateBug(prev, layerId, { visible: !bug.visible }) : prev
      })
    } else if (isStickerLayer(layerId)) {
      setProject((prev) => {
        const sticker = prev.stickers?.find((s) => s.id === layerId)
        return sticker ? updateSticker(prev, layerId, { visible: !sticker.visible }) : prev
      })
    } else if (layerId === 'decor') {
      setProject((prev) => updateDecor(prev, { visible: !(prev.decor?.visible ?? true) }))
    }
  }

  const handleFlip = (layerId) => {
    const speaker = getSpeaker(project, layerId)
    if (speaker) handleUpdateSpeakerTransform(layerId, { flipX: !speaker.transform.flipX })
    const bug = project.bugs?.find((b) => b.id === layerId)
    if (bug) handleUpdateBug(layerId, { flipX: !bug.flipX })
    const sticker = project.stickers?.find((s) => s.id === layerId)
    if (sticker) handleUpdateSticker(layerId, { flipX: !sticker.flipX })
  }

  const handleResetMask = (slotId) => {
    handleUpdateSpeakerMaskOptions(slotId, { feather: 0, threshold: 0, opacity: 1 })
  }

  // "More…" and "Edit text" bring the properties panel into view.
  const propertiesRef = useRef(null)
  const showProperties = (layerId, focusText = false) => {
    setSelectedLayer(layerId)
    // After the panel has rendered for this layer.
    requestAnimationFrame(() => {
      const panel = propertiesRef.current
      if (!panel) return
      panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      const target = (focusText && panel.querySelector('textarea')) || panel
      target.focus({ preventScroll: true })
    })
  }

  // Commands (modules/commands) are what the keys, the selection bar, the right-click menu
  // and the command palette run; the keys themselves live in modules/shortcuts.
  const anyModalOpen = showSettings || showProjectsModal || showShowsModal || showElementPicker || maskBrushSlot !== null || showShortcuts || whatsNew !== null || exportPrompt !== null || showCheck

  const handleDeleteSelected = (layerId) => {
    if (isExtraTextLayer(layerId)) handleRemoveText(layerId)
    else if (isBugLayer(layerId)) handleRemoveBug(layerId)
    else if (isStickerLayer(layerId)) handleRemoveSticker(layerId)
    // A speaker keeps its slot; deleting clears its photo. The slot stays selected.
    else if (isSpeakerLayer(layerId)) handleRemoveSpeaker(layerId)
  }

  const handleDuplicateSelected = (layerId) => {
    if (isTextLayer(layerId)) handleDuplicateText(layerId)
    else if (isBugLayer(layerId)) handleDuplicateBug(layerId)
    else if (isStickerLayer(layerId)) handleDuplicateSticker(layerId)
  }

  const openWhatsNew = useCallback(() => {
    const entries = shippedEntries()
    const current = currentVersion(entries)
    if (current) setWhatsNew({ version: current, entries })
  }, [])

  const closeWhatsNew = useCallback(() => {
    setWhatsNew((open) => {
      if (open) {
        try {
          localStorage.setItem(SEEN_KEY, open.version)
        } catch {
          /* storage full or blocked: showing again next launch is harmless */
        }
      }
      return null
    })
  }, [])

  const closeShortcuts = useCallback(() => setShowShortcuts(false), [])

  /** File > Import Video… and the toolbar button land here. The bridge, not
   * render timing, decides availability: the button always shows and says so
   * when the desktop app's video machinery is not there. */
  const handleImportVideo = () => {
    if (!isDesktopVideoScanAvailable()) {
      showError(t('app.needsDesktop'))
      return
    }
    setVideoScan({ targetSpeakerId: null })
  }

  // A video dropped anywhere on the desktop window opens the scan on the file
  // in place; gui.py forwards the real path, nothing is copied or uploaded.
  // The page sees where the file landed, the shell reports its path a moment later: a drop on
  // a speaker card scans for that card, so the end of the scan needs no left-or-right choice.
  const dropTarget = useRef(createDropTargetMemory())
  useEffect(() => {
    window.__youthumberVideoDropped = (path) =>
      setVideoScan({ targetSpeakerId: dropTarget.current.take(), initialPath: path })
    // Without this a dropped file would navigate the page away (browser/dev).
    const swallow = (e) => e.preventDefault()
    const noteDrop = (e) => dropTarget.current.remember(speakerIdAt(e.clientX, e.clientY))
    window.addEventListener('dragover', swallow)
    window.addEventListener('drop', swallow)
    window.addEventListener('drop', noteDrop)
    return () => {
      delete window.__youthumberVideoDropped
      window.removeEventListener('dragover', swallow)
      window.removeEventListener('drop', swallow)
      window.removeEventListener('drop', noteDrop)
    }
  }, [])

  /** Manual 9:16 <-> 16:9 flip; the auto-switch on vertical frames stays. */
  const handleToggleOrientation = () => {
    applyAndReframe((prev) =>
      prev.canvas.height > prev.canvas.width
        ? switchProjectToLandscape(prev)
        : switchProjectToPortrait(prev)
    )
  }

  const commandContext = (layerId, key) => ({
    layerId,
    project,
    canUndo,
    canRedo,
    isRemoving,
    key,
    undo: handleUndo,
    redo: handleRedo,
    newProject: () => {
      // Save before switching: the switch cancels the pending autosave.
      void flushAndStartNewProject({
        getProject,
        setProject,
        save: saveProjectToStorage,
        fresh: () => createDefaultProject(t('app.title')),
        // A silent failure reads as a dead menu item; say what happened.
        onSaveError: (err) =>
          showError(t('app.newProjectBlocked', { error: describeSaveError(err) })),
      }).then((switched) => {
        if (!switched)
          console.warn('New project cancelled: the current project could not be saved first')
      })
    },
    save: handleSaveProject,
    exportImage: handleExport,
    openProjects: () => setShowProjectsModal(true),
    importVideo: handleImportVideo,
    toggleOrientation: handleToggleOrientation,
    openHelp: () => setShowShortcuts(true),
    openPalette: () => setShowPalette(true),
    openSettings: () => setShowSettings(true),
    addText: handleAddText,
    addElement: () => setShowElementPicker(true),
    deselect: () => setSelectedLayer(null),
    editText: (id) => showProperties(id, true),
    showProperties: (id) => showProperties(id),
    duplicate: handleDuplicateSelected,
    remove: handleDeleteSelected,
    fitToHeadline: handleFitSticker,
    fitInside: handleFitInside,
    checkPicture: () => setShowCheck(true),
    toggleSafeAreas: handleToggleSafeAreas,
    setBehindText: handleStickerBehindText,
    flip: handleFlip,
    resetPosition: handleResetSpeakerTransform,
    resetMask: handleResetMask,
    removeBackground: handleTriggerRemoveBackground,
    autoFrame: (id) => handleAutoFrameSpeaker(id),
    matchHeadSizes: () => handleMatchHeadSizes(),
    nudge: (id, dx, dy) => setProject((prev) => nudgeLayer(prev, id, dx, dy)),
    reorderLayers: handleReorderLayers,
  })

  /** Runs `command` on `layerId` (the selection by default), if it applies and is enabled. */
  const runCommand = (command, layerId = selectedLayer, key) => {
    const ctx = commandContext(layerId, key)
    if (!command.appliesTo(layerId, project) || !isCommandEnabled(command, ctx)) return false
    command.run(ctx)
    return true
  }

  const handleShortcutKey = useStableCallback((event) => {
    // Open dialogs, menus and the palette handle their own keys.
    if (anyModalOpen || showPalette || contextMenu || event.defaultPrevented) return
    // Dialogs opened further down the tree (the video scan) say so on the page.
    if (document.querySelector('[aria-modal="true"]')) return
    // A new text is written over by typing: the writing begins here, and the key goes to it.
    // Until then the text can be moved and deleted like any other layer.
    const letter = event.key.length === 1 && !event.metaKey && !event.ctrlKey && !isTypingTarget(event.target)
    if (letter && project.textLayers?.some((layer) => layer.id === selectedLayer && layer.visible && layer.text === t('new.text'))) {
      canvasRef.current?.writeText(selectedLayer)
      return
    }
    const id = matchShortcut(event)
    if (!id) return
    const ran = runCommand(commandForShortcut(id), selectedLayer, event.key)
    // Arrows and Esc with nothing to act on keep doing what they do on the page; ⌘ keys
    // never reach the browser (⌘D would bookmark).
    if (ran || event.metaKey || event.ctrlKey) event.preventDefault()
  })

  useEffect(() => {
    window.addEventListener('keydown', handleShortcutKey)
    return () => window.removeEventListener('keydown', handleShortcutKey)
  }, [handleShortcutKey])

  /* The macOS menu bar runs the same commands as the shortcuts: the native side
     calls __youthumberNativeRun with a ShortcutId, or a command id for the
     commands that have no shortcut. useStableCallback keeps the bridge from
     going stale between renders. In a browser tab both are no-ops. */
  const runNativeMenuCommand = useStableCallback((id) => {
    const command = commandForShortcut(id) ?? commandForId(id)
    return command ? runCommand(command) : false
  })

  useEffect(() => {
    window.__youthumberNativeRun = runNativeMenuCommand
    const stopWaiting = installNativeMenusWhenReady()
    return () => {
      stopWaiting()
      delete window.__youthumberNativeRun
    }
  }, [runNativeMenuCommand])

  return (
    <div className="flex flex-col h-screen w-screen bg-surface-app text-ink overflow-hidden font-sans select-none">
      {showSettings && <SettingsView onClose={closeSettings} />}
      {/* The editor keeps its state under the settings, out of reach of keys and pointer. */}
      <div className="contents" inert={showSettings}>
      {/* 1. Header Toolbar */}
      <Toolbar
        project={project}
        onUpdateProjectName={handleUpdateProjectName}
        onSelectLayout={handleSelectLayout}
        onApplyShowPreset={handleApplyShowPreset}
        onOpenShows={() => setShowShowsModal(true)}
        onSaveProject={handleSaveProject}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        historyHead={historyHead}
        historyTips={historyTips}
        onGotoHistory={gotoHistory}
        onOpenProjects={() => setShowProjectsModal(true)}
        onImportVideo={handleImportVideo}
        onToggleOrientation={handleToggleOrientation}
        onExport={handleExport}
        exportSettings={exportSettings}
        onChangeExportSettings={(changes) => setExportSettings((prev) => ({ ...prev, ...changes }))}
        onCheckPicture={() => setShowCheck(true)}
        safeAreas={safeAreas}
        onToggleSafeAreas={handleToggleSafeAreas}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onOpenWhatsNew={openWhatsNew}
        onOpenPalette={() => setShowPalette(true)}
        onOpenSettings={() => setShowSettings(true)}
        onSetSpeakerCount={handleSetSpeakerCount}
        saveStatus={saveStatus}
      />

      {/* Main Workspace Area */}
      <div className="flex-1 min-h-0 overflow-y-auto xl:grid xl:grid-cols-[minmax(0,1.2fr)_minmax(440px,0.8fr)] xl:grid-rows-[minmax(0,1fr)_auto] xl:overflow-hidden">
        {/* Keep the canvas in view while the editing controls scroll independently. */}
        <div ref={canvasAreaRef} className="relative flex items-center justify-center p-3 sm:p-4 min-h-[50vh] bg-surface-panel overflow-hidden xl:min-h-0 xl:h-full">
          <div className="w-full max-w-5xl h-full min-h-0 flex items-center justify-center">
            <ThumbnailStudioCanvas
              ref={canvasRef}
              project={project}
              selectedLayer={selectedLayer}
              onSelectLayer={setSelectedLayer}
              onUpdateSpeakerTransform={handleUpdateSpeakerTransform}
              onUpdateTextLayer={handleUpdateText}
              onUpdateSticker={handleUpdateSticker}
              onUpdateBug={handleUpdateBug}
              onSelectionRectChange={setSelectionRect}
              onContextMenu={setContextMenu}
              safeAreas={safeAreas}
              flash={flash}
            />
          </div>
          <SelectionActionBar
            rect={selectionRect}
            viewportRef={canvasAreaRef}
            label={selectedLayer ? layerLabel(selectedLayer, project) : ''}
            commands={selectedLayer ? barCommands(selectedLayer, project) : []}
            isEnabled={(command) => isCommandEnabled(command, { layerId: selectedLayer, project, canUndo, canRedo, isRemoving })}
            onRun={(command, buttonRect) => {
              // "More…" lists everything this object can do, right under the button. The
              // properties panel it used to scroll to is usually on screen already, so
              // nothing seemed to happen.
              if (command.id === 'properties' && buttonRect) {
                setContextMenu({ layerId: selectedLayer, x: buttonRect.left, y: buttonRect.bottom + 4 })
              } else {
                runCommand(command)
              }
            }}
          />
          <ContextMenu
            menu={contextMenu}
            label={contextMenu ? layerLabel(contextMenu.layerId, project) : ''}
            project={project}
            isEnabled={(command) => isCommandEnabled(command, { layerId: contextMenu?.layerId, project, canUndo, canRedo, isRemoving })}
            onRun={(command) => {
              closeContextMenu()
              runCommand(command, contextMenu.layerId)
            }}
            onClose={closeContextMenu}
          />
          {showPalette && (
            <CommandPalette
              layerId={selectedLayer}
              project={project}
              isEnabled={(command) => isCommandEnabled(command, { layerId: selectedLayer, project, canUndo, canRedo, isRemoving })}
              onRun={(command) => {
                closePalette()
                runCommand(command)
              }}
              onClose={closePalette}
            />
          )}
        </div>

        {/* Editing controls share one scroll area; individual panels grow to fit their content. */}
        <div className="controls-sm min-w-0 bg-surface-raised border-t border-line-subtle flex flex-col divide-y divide-line-subtle items-stretch xl:min-h-0 xl:row-span-2 xl:col-start-2 xl:row-start-1 xl:overflow-y-auto xl:border-t-0 xl:border-l">
          {/* Layers Panel */}
          <LayersPanel
            project={project}
            selectedLayer={selectedLayer}
            onSelectLayer={setSelectedLayer}
            onReorderLayers={handleReorderLayers}
            onToggleVisibility={handleToggleVisibility}
            onRenameLayer={handleRenameLayer}
            onAddElement={() => setShowElementPicker(true)}
            onAddText={handleAddText}
            onAddBug={handleAddBug}
            onDeleteLayer={handleDeleteSelected}
            flash={flash}
          />

          {/* Properties Panel */}
          <div ref={propertiesRef} tabIndex={-1} aria-label={t('app.properties')} className="outline-none scroll-mb-4">
          <PropertiesPanel
            selectedLayer={selectedLayer}
            project={project}
            onUpdateText={handleUpdateText}
            onUpdateDecor={handleUpdateDecor}
            onUpdateBug={handleUpdateBug}
            onRemoveBug={handleRemoveBug}
            onDuplicateBug={handleDuplicateBug}
            onDuplicateText={handleDuplicateText}
            onRemoveText={handleRemoveText}
            onUpdateSticker={handleUpdateSticker}
            onRemoveSticker={handleRemoveSticker}
            onDuplicateSticker={handleDuplicateSticker}
            onFitSticker={handleFitSticker}
            onStickerBehindText={handleStickerBehindText}
            onUpdateSpeakerTransform={handleUpdateSpeakerTransform}
            onSetSpeakerCrop={handleSetSpeakerCrop}
            onUpdateBackground={handleUpdateBackground}
            onResetSpeakerTransform={handleResetSpeakerTransform}
            onUpdateSpeakerMaskOptions={handleUpdateSpeakerMaskOptions}
          />
          </div>
        </div>

        {/* Speaker controls stay below the canvas; the editor spans both rows. */}
        <div className="controls-sm xl:col-start-1 xl:row-start-2 xl:min-h-0 xl:max-h-[40vh] xl:overflow-y-auto">
          <SpeakerSlotsPanel
            project={project}
            removalOf={removalOf}
            {...speakerCardHandlers}
            selectedLayer={selectedLayer}
            onSelectSpeaker={setSelectedLayer}
            onEditMask={setMaskBrushSlot}
            onToggleManualMask={handleToggleManualMask}
            onMatchHeadSizes={handleMatchHeadSizes}
            onUploadBackgroundImage={handleUploadBackgroundImage}
            onClearBackgroundImage={handleClearBackgroundImage}
            onOpenVideoScan={(speakerId) => setVideoScan({ targetSpeakerId: speakerId })}
          />
        </div>
      </div>

      <Suspense fallback={null}>
      {/* Project Manager Modal */}
      {showProjectsModal && (
        <ProjectGalleryModal
          currentProjectId={project.id}
          onLoadProject={(loaded) => setProject(loaded)}
          onClose={() => setShowProjectsModal(false)}
        />
      )}

      {maskBrushSlot !== null && getSpeaker(project, maskBrushSlot) && (
        <Suspense fallback={null}>
          <MaskBrushModal
            speaker={getSpeaker(project, maskBrushSlot)}
            onApply={(url) => handleApplyManualMask(maskBrushSlot, url)}
            onClose={() => setMaskBrushSlot(null)}
          />
        </Suspense>
      )}
      {showElementPicker && (
        <ElementPickerModal onPick={handleAddElement} onClose={() => setShowElementPicker(false)} />
      )}

      {showShortcuts && <ShortcutsModal onClose={closeShortcuts} />}
      {showCheck && (
        <PictureCheckModal
          project={project}
          measure={measurePicture}
          onFitInside={handleFitInside}
          onShowLayer={(layerId) => {
            setShowCheck(false)
            showProperties(layerId)
          }}
          onClose={closeCheck}
        />
      )}

      <VideoDropFeedback opened={videoScan} describeSpeaker={(id) => speakerLabel(project, id)} />
      {videoScan !== undefined && (
        <VideoScanModal
          key={`${videoScan.targetSpeakerId ?? 'all'}:${videoScan.initialPath ?? ''}`}
          project={project}
          targetSpeakerId={videoScan.targetSpeakerId}
          initialPath={videoScan.initialPath ?? null}
          scan={lastVideoScan}
          onScanComplete={setLastVideoScan}
          onAssign={handleUploadSpeakerSource}
          onClose={() => setVideoScan(undefined)}
        />
      )}
      {exportPrompt && (
        <ExportPromptModal kind={exportPrompt.kind} path={exportPrompt.path} message={exportPrompt.message} onChoose={answerExportPrompt} />
      )}
      {whatsNew && (
        <WhatsNewModal version={whatsNew.version} entries={whatsNew.entries} onClose={closeWhatsNew} />
      )}

      {/* Show Preset Preferences Modal */}
      {showShowsModal && (
        <ShowPresetModal
          currentProject={project}
          onApplyShow={handleApplyShowPreset}
          onClose={() => setShowShowsModal(false)}
        />
      )}
      </Suspense>
      </div>
      <Toasts />
    </div>
  )
}

export default App
