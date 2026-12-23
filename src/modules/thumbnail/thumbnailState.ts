import { normalizeCrop, type Crop } from './imageCrop'
import type {
  PanelRect,
  BugState,
  ExtraTextState,
  StickerState,
  DecorElementState,
  DecorState,
  ThumbnailProject,
  SpeakerState,
  LayerId,
  LayoutPreset,
  MaskRefinementOptions,
  SlotFrame,
  TransformState,
} from '../../types/thumbnail'
import { CANVAS_WIDTH, CANVAS_HEIGHT } from './canvasSize'
import { MAX_SPEAKERS, getDefaultLayout, getLayout, positionLabels } from './layouts'
import { t } from '../../i18n/i18n'

export { CANVAS_WIDTH, CANVAS_HEIGHT }

export const PROJECT_VERSION = 2

const NON_SPEAKER_LAYERS = new Set(['background', 'decor', 'text'])

export function isStickerLayer(layerId: LayerId): boolean {
  return layerId.startsWith('stk_')
}

export function isTextLayer(layerId: LayerId): boolean {
  return layerId === 'text' || layerId.startsWith('txt_')
}

export function isExtraTextLayer(layerId: LayerId): boolean {
  return layerId.startsWith('txt_')
}

export function isBugLayer(layerId: LayerId): boolean {
  return layerId.startsWith('bug_')
}

export function isSpeakerLayer(layerId: LayerId): boolean {
  return (
    !NON_SPEAKER_LAYERS.has(layerId) &&
    !isStickerLayer(layerId) &&
    !isExtraTextLayer(layerId) &&
    !isBugLayer(layerId)
  )
}

export function newTextLayerId(): string {
  return `txt_${Math.random().toString(36).slice(2, 9)}`
}

export function newBugId(): string {
  return `bug_${Math.random().toString(36).slice(2, 9)}`
}

export function newStickerId(): string {
  return `stk_${Math.random().toString(36).slice(2, 9)}`
}

export function newSpeakerId(): string {
  return `spk_${Math.random().toString(36).slice(2, 9)}`
}

/** Default names by position: Host, Guest, Guest 2, Guest 3. */
export function defaultSpeakerName(index: number): string {
  if (index === 0) return t('speaker.host')
  if (index === 1) return t('speaker.guest')
  return t('speaker.guestN', { n: index })
}

export function createDefaultSpeaker(name: string, id = newSpeakerId()): SpeakerState {
  return {
    id,
    name,
    sourceImageUrl: null,
    sourceImageHash: undefined,
    maskUrl: null,
    objectsMaskUrl: null,
    manualMaskUrl: null,
    manualMaskEnabled: undefined,
    cutoutUrl: null,
    isProcessing: false,
    processingProgress: 0,
    processingStatus: undefined,
    error: null,
    visible: true,
    transform: { x: CANVAS_WIDTH / 2, y: 420, scaleX: 1, scaleY: 1, rotation: 0, flipX: false },
    removerId: undefined,
  }
}

function clampCount(count: number): number {
  return Math.min(MAX_SPEAKERS, Math.max(1, Math.round(count)))
}

/** Puts each speaker at its slot's default transform for the given layout. */
function placeInSlots(speakers: SpeakerState[], layout: LayoutPreset): SpeakerState[] {
  return speakers.map((speaker, i) => ({
    ...speaker,
    transform: { ...layout.slots[i].transform },
    placedByHand: undefined,
  }))
}

export function createDefaultProject(name = t('app.title'), speakerCount = 2): ThumbnailProject {
  const now = new Date().toISOString()
  const count = clampCount(speakerCount)
  const layout = getDefaultLayout(count)
  const speakers = placeInSlots(
    Array.from({ length: count }, (_, i) => createDefaultSpeaker(defaultSpeakerName(i))),
    layout
  )

  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    createdAt: now,
    updatedAt: now,
    version: PROJECT_VERSION,
    canvas: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
    background: {
      type: 'solid',
      color: '#111827',
      imageUrl: null,
      gradient: null,
      transform: { x: 0, y: 0, scaleX: 1, scaleY: 1 },
    },
    speakers,
    layoutId: layout.id,
    text: {
      text: t('new.headline'),
      fontFamily: 'Montserrat',
      fontSize: 64,
      fontWeight: 'bold',
      fontStyle: 'normal',
      textAlign: 'center',
      fillColor: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 4,
      shadowColor: 'rgba(0, 0, 0, 0.75)',
      shadowBlur: 12,
      shadowOffsetX: 3,
      shadowOffsetY: 5,
      transform: { x: 640, y: 110, scaleX: 1, scaleY: 1, rotation: 0 },
      visible: true,
    },
    decor: { visible: true, seed: 1, elements: {} },
    layerOrder: ['background', 'decor', ...speakers.map((s) => s.id), 'text'],
  }
}

export function getSpeaker(project: ThumbnailProject, speakerId: string): SpeakerState | undefined {
  return project.speakers.find((s) => s.id === speakerId)
}

/** The project's layout, falling back to the default for its speaker count. */
export function currentLayout(project: ThumbnailProject): LayoutPreset {
  const layout = getLayout(project.layoutId)
  return layout && layout.speakerCount === project.speakers.length
    ? layout
    : getDefaultLayout(project.speakers.length, project.canvas.height > project.canvas.width)
}

export function switchProjectToPortrait(project: ThumbnailProject): ThumbnailProject {
  if (project.canvas.height > project.canvas.width) return project
  const next = { ...project, canvas: { width: 720, height: 1280 } }
  return applyLayout(next, getDefaultLayout(next.speakers.length, true))
}

export function switchProjectToLandscape(project: ThumbnailProject): ThumbnailProject {
  if (project.canvas.width > project.canvas.height) return project
  const next = { ...project, canvas: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT } }
  return applyLayout(next, getDefaultLayout(next.speakers.length))
}

/**
 * Which speakers need auto-framing after `before` became `after` because of a change
 * to `speakerId`: just that speaker, unless the canvas changed shape, which moves everyone.
 */
export function reframeTargets(
  before: ThumbnailProject,
  after: ThumbnailProject,
  speakerId: string
): string[] {
  const reshaped =
    before.canvas.width !== after.canvas.width || before.canvas.height !== after.canvas.height
  return reshaped ? after.speakers.map((s) => s.id) : [speakerId]
}

/** "Left · Olli": the speaker's position on the thumbnail plus their name. */
export function speakerLabel(project: ThumbnailProject, speakerId: string): string {
  const index = project.speakers.findIndex((s) => s.id === speakerId)
  if (index < 0) return ''
  const position = positionLabels(project.speakers.length)[index]
  const name = project.speakers[index].name.trim()
  return name ? `${position} · ${name}` : position
}

/** The name the user gave a layer in the Layers panel, if any. */
export function customLayerName(project: ThumbnailProject, layerId: LayerId): string | undefined {
  return project.layerNames?.[layerId]
}

/** Names a layer. Surrounding spaces are dropped; an empty name restores the default. */
export function setLayerName(project: ThumbnailProject, layerId: LayerId, name: string): ThumbnailProject {
  const clean = name.trim()
  const current = project.layerNames?.[layerId]
  if (clean === (current ?? '')) return project
  const { [layerId]: _old, ...others } = project.layerNames ?? {}
  const layerNames = clean ? { ...others, [layerId]: clean } : others
  return { ...project, updatedAt: new Date().toISOString(), layerNames }
}

/** Where auto-frame should aim this speaker, given its position in the current layout. */
export function slotFrameFor(project: ThumbnailProject, speakerId: string): SlotFrame | undefined {
  const index = project.speakers.findIndex((s) => s.id === speakerId)
  if (index < 0) return undefined
  return currentLayout(project).slots[index]?.frame
}

/** The panel a speaker is clipped to in the current layout, if the layout has panels. */
export function panelFor(project: ThumbnailProject, speakerId: string): PanelRect | undefined {
  const index = project.speakers.findIndex((s) => s.id === speakerId)
  if (index < 0) return undefined
  const layout = getLayout(project.layoutId)
  if (!layout || layout.speakerCount !== project.speakers.length) return undefined
  return layout.slots[index]?.panel
}

function updateSpeaker(
  project: ThumbnailProject,
  speakerId: string,
  update: (speaker: SpeakerState) => SpeakerState,
  touch = true
): ThumbnailProject {
  return {
    ...project,
    ...(touch ? { updatedAt: new Date().toISOString() } : {}),
    speakers: project.speakers.map((s) => (s.id === speakerId ? update(s) : s)),
  }
}

export function setSpeakerSource(
  project: ThumbnailProject,
  speakerId: string,
  sourceUrl: string,
  hash?: string
): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({
    ...s,
    sourceImageUrl: sourceUrl,
    sourceImageHash: hash,
    cutoutUrl: null,
    maskUrl: null,
    objectsMaskUrl: null,
    manualMaskUrl: null,
    manualMaskEnabled: undefined,
    placedByHand: undefined,
    isProcessing: false,
    processingProgress: 0,
    error: null,
  }))
}

export function setSpeakerProcessing(
  project: ThumbnailProject,
  speakerId: string,
  isProcessing: boolean,
  progress = 0,
  status?: string,
  error?: string | null
): ThumbnailProject {
  return updateSpeaker(
    project,
    speakerId,
    (s) => ({
      ...s,
      isProcessing,
      processingProgress: progress,
      processingStatus: status,
      error: error ?? null,
    }),
    false
  )
}

export function setSpeakerCutout(
  project: ThumbnailProject,
  speakerId: string,
  cutoutUrl: string,
  maskUrl: string,
  removerId?: string,
  objectsMaskUrl?: string | null
): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({
    ...s,
    cutoutUrl,
    maskUrl,
    // Kept when only the cutout is recomposited (mask sliders), replaced on a new removal.
    objectsMaskUrl: objectsMaskUrl === undefined ? (s.objectsMaskUrl ?? null) : objectsMaskUrl,
    removerId,
    isProcessing: false,
    processingProgress: 100,
    error: null,
  }))
}

export function updateSpeakerTransform(
  project: ThumbnailProject,
  speakerId: string,
  transform: Partial<TransformState>
): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({
    ...s,
    transform: { ...s.transform, ...transform },
  }))
}

const PLACEMENT_KEYS = ['x', 'y', 'scaleX', 'scaleY', 'rotation'] as const

/** A move, resize or rotation by the user. Flipping alone doesn't count as placing. */
export function placeSpeakerByHand(
  project: ThumbnailProject,
  speakerId: string,
  transform: Partial<TransformState>
): ThumbnailProject {
  const old = getSpeaker(project, speakerId)?.transform
  const moved = PLACEMENT_KEYS.some((k) => transform[k] !== undefined && transform[k] !== old?.[k])
  const next = updateSpeakerTransform(project, speakerId, transform)
  return moved ? updateSpeaker(next, speakerId, (s) => ({ ...s, placedByHand: true })) : next
}

/** A placement the app worked out (auto-frame, reset): later removals may re-frame it. */
export function autoPlaceSpeaker(
  project: ThumbnailProject,
  speakerId: string,
  transform: Partial<TransformState>
): ThumbnailProject {
  return updateSpeaker(updateSpeakerTransform(project, speakerId, transform), speakerId, (s) => ({
    ...s,
    placedByHand: undefined,
  }))
}

/**
 * Whether a placement worked out for the speaker in `before` may still be applied to `now`.
 * Measuring a cutout takes a moment; a move, a new photo, cutout or slot meanwhile wins.
 */
export function placementStillWanted(before: ThumbnailProject, now: ThumbnailProject, speakerId: string): boolean {
  const a = getSpeaker(before, speakerId)
  const b = getSpeaker(now, speakerId)
  return (
    !!a &&
    !!b &&
    a.sourceImageUrl === b.sourceImageUrl &&
    a.cutoutUrl === b.cutoutUrl &&
    slotFrameFor(before, speakerId) === slotFrameFor(now, speakerId) &&
    PLACEMENT_KEYS.every((k) => a.transform[k] === b.transform[k])
  )
}

/** Trims (or with `undefined` restores) a speaker's photo. The crop is normalized so a hand-edited value cannot hide the photo. */
export function setSpeakerCrop(project: ThumbnailProject, speakerId: string, crop: Crop | undefined): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({ ...s, crop: normalizeCrop(crop) }))
}

export function updateSpeakerMaskOptions(
  project: ThumbnailProject,
  speakerId: string,
  maskOptions: Partial<MaskRefinementOptions>
): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({
    ...s,
    maskOptions: {
      feather: 0,
      threshold: 0,
      opacity: 1,
      invert: false,
      ...(s.maskOptions || {}),
      ...maskOptions,
    },
  }))
}

export function toggleSpeakerVisibility(project: ThumbnailProject, speakerId: string): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({ ...s, visible: !s.visible }))
}

export function renameSpeaker(project: ThumbnailProject, speakerId: string, name: string): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({ ...s, name }))
}

/** Removes a speaker's photo and cutout; the speaker slot itself stays. */
export function clearSpeakerImage(project: ThumbnailProject, speakerId: string): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({
    ...s,
    sourceImageUrl: null,
    sourceImageHash: undefined,
    maskUrl: null,
    objectsMaskUrl: null,
    manualMaskUrl: null,
    manualMaskEnabled: undefined,
    cutoutUrl: null,
    isProcessing: false,
    processingProgress: 0,
    error: null,
  }))
}

/**
 * Changes the number of speakers (clamped to 1–4). Speakers are added or dropped on
 * the right; the rest keep their photos. Switches to that count's default layout and
 * places everyone at its slots — the caller re-runs auto-frame for speakers with cutouts.
 * The headline style is left alone.
 */
export function setSpeakerCount(project: ThumbnailProject, count: number): ThumbnailProject {
  const target = clampCount(count)
  const current = project.speakers
  if (target === current.length) return project

  const kept = current.slice(0, target)
  const added = Array.from({ length: target - kept.length }, (_, i) =>
    createDefaultSpeaker(defaultSpeakerName(kept.length + i))
  )
  const layout = getDefaultLayout(target, project.canvas.height > project.canvas.width)
  const speakers = placeInSlots([...kept, ...added], layout)

  const removedIds = new Set(current.slice(target).map((s) => s.id))
  let layerOrder = project.layerOrder.filter((id) => !removedIds.has(id))
  if (added.length) {
    const textIndex = layerOrder.indexOf('text')
    const insertAt = textIndex >= 0 ? textIndex : layerOrder.length
    layerOrder = [
      ...layerOrder.slice(0, insertAt),
      ...added.map((s) => s.id),
      ...layerOrder.slice(insertAt),
    ]
  }

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    speakers,
    layoutId: layout.id,
    layerOrder,
  }
}

/**
 * Swaps a speaker with its left (-1) or right (+1) neighbour and puts both at their new
 * slots' default transforms — the caller re-runs auto-frame for speakers with cutouts.
 */
export function moveSpeaker(project: ThumbnailProject, speakerId: string, delta: -1 | 1): ThumbnailProject {
  const from = project.speakers.findIndex((s) => s.id === speakerId)
  const to = from + delta
  if (from < 0 || to < 0 || to >= project.speakers.length) return project

  const speakers = [...project.speakers]
  ;[speakers[from], speakers[to]] = [speakers[to], speakers[from]]
  const layout = currentLayout(project)
  speakers[from] = { ...speakers[from], transform: { ...layout.slots[from].transform }, placedByHand: undefined }
  speakers[to] = { ...speakers[to], transform: { ...layout.slots[to].transform }, placedByHand: undefined }

  return { ...project, updatedAt: new Date().toISOString(), speakers }
}

/** Applies a layout chosen by the user: slot positions plus headline style. */
export function applyLayout(project: ThumbnailProject, layout: LayoutPreset): ThumbnailProject {
  if (layout.speakerCount !== project.speakers.length) return project
  const style = layout.textStyleAndPosition

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    layoutId: layout.id,
    speakers: placeInSlots(project.speakers, layout),
    text: {
      ...project.text,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontStyle: style.fontStyle,
      textAlign: style.textAlign,
      fillColor: style.fillColor,
      strokeColor: style.strokeColor,
      strokeWidth: style.strokeWidth,
      shadowColor: style.shadowColor,
      shadowBlur: style.shadowBlur,
      shadowOffsetX: style.shadowOffsetX,
      shadowOffsetY: style.shadowOffsetY,
      transform: { ...style.transform },
      visible: style.visible,
    },
  }
}

/** Merges any background settings (type, colour, gradient, photo, blur, darken, vignette). */
export function updateBackground(
  project: ThumbnailProject,
  updates: Partial<ThumbnailProject['background']>
): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    background: { ...project.background, ...updates },
  }
}

export function setBackgroundImage(project: ThumbnailProject, imageUrl: string): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    background: { ...project.background, type: 'image', imageUrl },
  }
}

export function setBackgroundColor(project: ThumbnailProject, color: string): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    background: { ...project.background, type: 'solid', color },
  }
}

export function setBackgroundGradient(
  project: ThumbnailProject,
  gradient: { colors: string[]; angle: number }
): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    background: { ...project.background, type: 'gradient', gradient },
  }
}

/** Updates the headline, or the extra text block `layerId` (`txt_…`). */
export function updateTextLayer(
  project: ThumbnailProject,
  updates: Partial<ThumbnailProject['text']>,
  layerId: LayerId = 'text'
): ThumbnailProject {
  const merge = <T extends ThumbnailProject['text']>(text: T): T => ({
    ...text,
    ...updates,
    transform: { ...text.transform, ...(updates.transform || {}) },
  })
  if (layerId === 'text') {
    return { ...project, updatedAt: new Date().toISOString(), text: merge(project.text) }
  }
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    textLayers: (project.textLayers ?? []).map((layer) => (layer.id === layerId ? merge(layer) : layer)),
  }
}

/** A new extra text block: smaller than the headline, centred, on top of everything. */
export function createTextLayer(project: ThumbnailProject, id = newTextLayerId()): ExtraTextState {
  return {
    ...project.text,
    id,
    text: t('new.text'),
    fontSize: 48,
    splashStyle: 'none',
    accentLines: 'none',
    transform: {
      x: project.canvas.width / 2,
      y: project.canvas.height * 0.82,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    },
    visible: true,
  }
}

/**
 * Copies the headline or an extra text block into a new extra text block, with the same look
 * and a small offset, placed right above the original. The headline itself stays as it is.
 */
export function duplicateTextLayer(
  project: ThumbnailProject,
  sourceId: LayerId,
  newId = newTextLayerId()
): ThumbnailProject {
  const source = sourceId === 'text' ? project.text : project.textLayers?.find((layer) => layer.id === sourceId)
  if (!source) return project
  const { x, y } = source.transform
  const copy: ExtraTextState = { ...source, id: newId, transform: { ...source.transform, x: x + 30, y: y + 30 } }
  const order = project.layerOrder.filter((id) => id !== newId)
  order.splice(order.indexOf(sourceId) + 1, 0, newId)
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    textLayers: [...(project.textLayers ?? []), copy],
    layerOrder: order,
  }
}

export function addTextLayer(project: ThumbnailProject, layer: ExtraTextState): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    textLayers: [...(project.textLayers ?? []), layer],
    layerOrder: [...project.layerOrder, layer.id],
  }
}

export function removeTextLayer(project: ThumbnailProject, layerId: LayerId): ThumbnailProject {
  return {
    ...setLayerName(project, layerId, ''),
    updatedAt: new Date().toISOString(),
    textLayers: (project.textLayers ?? []).filter((layer) => layer.id !== layerId),
    layerOrder: project.layerOrder.filter((id) => id !== layerId),
  }
}

/** Adds a bug on top of everything. */
export function addBug(project: ThumbnailProject, bug: BugState): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    bugs: [...(project.bugs ?? []), bug],
    layerOrder: [...project.layerOrder, bug.id],
  }
}

export function updateBug(
  project: ThumbnailProject,
  bugId: string,
  updates: Partial<Omit<BugState, 'id'>>
): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    bugs: (project.bugs ?? []).map((b) => (b.id === bugId ? { ...b, ...updates } : b)),
  }
}

export function removeBug(project: ThumbnailProject, bugId: string): ThumbnailProject {
  return {
    ...setLayerName(project, bugId, ''),
    updatedAt: new Date().toISOString(),
    bugs: (project.bugs ?? []).filter((b) => b.id !== bugId),
    layerOrder: project.layerOrder.filter((id) => id !== bugId),
  }
}

/**
 * A new bug sized to `naturalWidth`×`naturalHeight`: 160px wide (or tall, if portrait-shaped
 * and tall), tucked into the bottom-right corner.
 */
export function createBug(
  project: ThumbnailProject,
  imageUrl: string,
  name: string,
  naturalWidth: number,
  naturalHeight: number,
  id = newBugId()
): BugState {
  const aspect = naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 1
  const longest = 160
  const width = aspect >= 1 ? longest : Math.round(longest * aspect)
  const height = aspect >= 1 ? Math.round(longest / aspect) : longest
  const margin = 24
  return {
    id,
    name,
    imageUrl,
    x: project.canvas.width - margin - width / 2,
    y: project.canvas.height - margin - height / 2,
    width,
    height,
    rotation: 0,
    opacity: 1,
    shadow: false,
    visible: true,
  }
}

/** Merges Graphics layer settings; `elements` merges per element. */
export function updateDecor(
  project: ThumbnailProject,
  updates: Partial<Omit<DecorState, 'elements'>> & {
    elements?: { [K in keyof DecorState['elements']]?: Partial<DecorElementState> }
  }
): ThumbnailProject {
  const current: DecorState = project.decor ?? { visible: true, seed: 1, elements: {} }
  const elements = { ...current.elements }
  for (const [id, element] of Object.entries(updates.elements ?? {})) {
    const key = id as keyof DecorState['elements']
    elements[key] = { ...(current.elements[key] ?? { on: false }), ...element }
  }
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    decor: { ...current, ...updates, elements },
  }
}

/**
 * Adds an element. `behindText` puts it just under the headline (a banner or bubble the
 * text sits on); otherwise it goes on top of everything.
 */
export function addSticker(
  project: ThumbnailProject,
  sticker: StickerState,
  behindText = false
): ThumbnailProject {
  const order = project.layerOrder
  const textIndex = order.indexOf('text')
  const layerOrder =
    behindText && textIndex >= 0
      ? [...order.slice(0, textIndex), sticker.id, ...order.slice(textIndex)]
      : [...order, sticker.id]
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    stickers: [...(project.stickers ?? []), sticker],
    layerOrder,
  }
}

export function updateSticker(
  project: ThumbnailProject,
  stickerId: string,
  updates: Partial<Omit<StickerState, 'id' | 'colors'>> & { colors?: Partial<StickerState['colors']> }
): ThumbnailProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    stickers: (project.stickers ?? []).map((s) =>
      s.id === stickerId
        ? { ...s, ...updates, colors: { ...s.colors, ...(updates.colors ?? {}) } }
        : s
    ),
  }
}

export function removeSticker(project: ThumbnailProject, stickerId: string): ThumbnailProject {
  return {
    ...setLayerName(project, stickerId, ''),
    updatedAt: new Date().toISOString(),
    stickers: (project.stickers ?? []).filter((s) => s.id !== stickerId),
    layerOrder: project.layerOrder.filter((id) => id !== stickerId),
  }
}

/** Moves an element to just under the headline (true) or to the top of the stack (false). */
export function setStickerBehindText(
  project: ThumbnailProject,
  stickerId: string,
  behindText: boolean
): ThumbnailProject {
  const rest = project.layerOrder.filter((id) => id !== stickerId)
  const textIndex = rest.indexOf('text')
  const layerOrder =
    behindText && textIndex >= 0
      ? [...rest.slice(0, textIndex), stickerId, ...rest.slice(textIndex)]
      : [...rest, stickerId]
  return { ...project, updatedAt: new Date().toISOString(), layerOrder }
}

export function reorderLayers(project: ThumbnailProject, newOrder: LayerId[]): ThumbnailProject {
  return { ...project, updatedAt: new Date().toISOString(), layerOrder: [...newOrder] }
}

/** The mask a speaker's cutout is made from: with objects when "Keep objects" is on and the engine made one. */
export function activeMaskUrl(speaker: SpeakerState): string | null {
  if (speaker.maskOptions?.keepObjects && speaker.objectsMaskUrl) return speaker.objectsMaskUrl
  return speaker.maskUrl
}

/** Moves a speaker, text, logo or element by `dx`, `dy` canvas px; other layers don't move. */
export function nudgeLayer(project: ThumbnailProject, layerId: LayerId, dx: number, dy: number): ThumbnailProject {
  const speaker = getSpeaker(project, layerId)
  if (speaker) {
    const { x, y } = speaker.transform
    return placeSpeakerByHand(project, layerId, { x: x + dx, y: y + dy })
  }
  const text = layerId === 'text' ? project.text : project.textLayers?.find((layer) => layer.id === layerId)
  if (text) {
    const { x, y } = text.transform
    return updateTextLayer(project, { transform: { ...text.transform, x: x + dx, y: y + dy } }, layerId)
  }
  const bug = project.bugs?.find((b) => b.id === layerId)
  if (bug) return updateBug(project, layerId, { x: bug.x + dx, y: bug.y + dy })
  const sticker = project.stickers?.find((s) => s.id === layerId)
  if (sticker) return updateSticker(project, layerId, { x: sticker.x + dx, y: sticker.y + dy })
  return project
}

/** Stores the hand-painted layer (null removes it) and switches it on, so painting is always visible. */
export function setSpeakerManualMask(project: ThumbnailProject, speakerId: string, url: string | null): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({
    ...s,
    manualMaskUrl: url,
    manualMaskEnabled: true,
  }))
}

export function setSpeakerManualMaskEnabled(project: ThumbnailProject, speakerId: string, enabled: boolean): ThumbnailProject {
  return updateSpeaker(project, speakerId, (s) => ({ ...s, manualMaskEnabled: enabled }))
}

/** The hand-painted layer to apply over the automatic mask, or null when absent or switched off. */
export function activeManualMaskUrl(speaker: SpeakerState): string | null {
  if (speaker.manualMaskEnabled === false) return null
  return speaker.manualMaskUrl ?? null
}
