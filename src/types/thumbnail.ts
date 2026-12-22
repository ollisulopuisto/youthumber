import type { Crop } from '../modules/thumbnail/imageCrop'
export interface TransformState {
  x: number
  y: number
  scaleX: number
  scaleY: number
  rotation: number
  flipX?: boolean
}

export interface MaskRefinementOptions {
  feather: number // 0 to 20 px
  threshold: number // 0 to 255 (0 = off)
  opacity: number // 0 to 1
  invert?: boolean
  /** Use the mask that also keeps objects (mic stand, chair), when the engine made one. */
  keepObjects?: boolean
}

export interface SpeakerState {
  /** Stable generated id (`spk_…`), also the speaker's canvas/layer id. Position = index in `speakers`. */
  id: string
  /** User-editable name shown next to the position label, e.g. "Left · Olli". */
  name: string
  sourceImageUrl: string | null
  sourceImageHash?: string
  maskUrl: string | null
  /** BiRefNet mask including objects around the person; null without the matting model. */
  objectsMaskUrl?: string | null
  cutoutUrl: string | null
  /**
   * Hand-painted corrections, kept apart from the automatic mask so a new removal run
   * does not discard them. RGBA PNG at photo size: alpha is how much a pixel was painted,
   * red is the painted value (255 restore, 0 erase).
   */
  manualMaskUrl?: string | null
  /** Missing means on. Lets the hand edits be compared against the plain automatic cutout. */
  manualMaskEnabled?: boolean
  isProcessing: boolean
  processingProgress: number
  processingStatus?: string
  error?: string | null
  visible: boolean
  transform: TransformState
  /** The user moved or resized this speaker, so auto-framing after a background removal leaves them be. */
  placedByHand?: boolean
  maskOptions?: MaskRefinementOptions
  removerId?: string
  /** Part of the photo trimmed away, as fractions of its edges. Missing means uncropped. */
  crop?: Crop
}

export interface BackgroundGradient {
  colors: string[]
  angle: number
  /** Missing on gradients saved before radial existed; treated as linear. */
  type?: 'linear' | 'radial'
}

export interface BackgroundState {
  type: 'image' | 'solid' | 'gradient'
  color: string
  imageUrl: string | null
  gradient: BackgroundGradient | null
  /** Photo blur in canvas pixels (0 = sharp). */
  imageBlur?: number
  /** Photo darkening, 0–1. */
  imageDarken?: number
  /** Edge darkening over any background, 0–1. */
  vignette?: number
  transform: {
    x: number
    y: number
    scaleX: number
    scaleY: number
  }
}

export interface TextLayerState {
  text: string
  fontFamily: string
  fontSize: number
  /** Line spacing multiplier used by Fabric text objects (1.16 is Fabric's default). */
  lineHeight?: number
  fontWeight: string | number
  fontStyle?: 'normal' | 'italic'
  textAlign: 'left' | 'center' | 'right'
  fillColor: string
  strokeColor?: string
  strokeWidth?: number
  shadowColor?: string
  shadowBlur?: number
  shadowOffsetX?: number
  shadowOffsetY?: number
  /** Forward lean in degrees (drawn as a skew); negative leans back. */
  slant?: number
  /** Second fill colour: with `fillGradient`, the text fades top to bottom from fillColor. */
  fillColor2?: string
  fillGradient?: boolean
  /** Lines painted in `accentColor` instead of the fill. */
  accentLines?: 'none' | 'first' | 'last' | 'alternate'
  accentColor?: string
  /** 'color' paints the accent lines; 'box' puts them on a bar of accentColor in accentTextColor. */
  accentStyle?: 'color' | 'box'
  accentTextColor?: string
  /** 3D side: depth in px (0 = flat), direction in degrees (0 = right, 90 = down), colour. */
  extrudeDepth?: number
  extrudeAngle?: number
  extrudeColor?: string
  /** Shape drawn behind the text; the seed keeps a splat's shape between redraws. */
  splashStyle?: 'none' | 'burst' | 'splat' | 'brush' | 'rays'
  splashColor?: string
  splashSize?: number
  splashSeed?: number
  transform: TransformState
  visible: boolean
}

export interface DecorElementState {
  on: boolean
  color?: string
  /** 0–1 */
  opacity?: number
  position?: 'left' | 'center' | 'right'
}

/** The Graphics layer: loud decorations (rays, chart, arrow…); see modules/thumbnail/decor.js. */
export interface DecorState {
  visible: boolean
  /** Keeps random shapes the same between redraws; Shuffle picks a new one. */
  seed: number
  elements: Partial<Record<'rays' | 'speedLines' | 'chart' | 'arrow' | 'halftone' | 'slashes' | 'sparkles', DecorElementState>>
}

/** A vector element placed on the thumbnail (src/data/elements.js). Id and layer id: `stk_…`. */
export interface StickerState {
  id: string
  /** Which element from the library. */
  elementId: string
  colors: { primary: string; accent: string }
  /** Replaces the element's own text, for elements that have a label. */
  text?: string
  /** Multiplies the element's stroke widths. */
  lineWeight: number
  /** Die-cut sticker border width in canvas px (0 = none) and its colour. */
  outline: number
  outlineColor: string
  shadow: boolean
  opacity: number
  visible: boolean
  /** Centre, size in canvas px (stretching keeps line widths even), rotation in degrees. */
  x: number
  y: number
  width: number
  height: number
  rotation: number
  flipX?: boolean
}

/** An extra text block besides the headline. Layer id: `txt_…`. */
export interface ExtraTextState extends TextLayerState {
  id: string
}

/** A logo or "bug": an uploaded image pinned to the thumbnail. Layer id: `bug_…`. */
export interface BugState {
  id: string
  name: string
  imageUrl: string
  /** Centre, size in canvas px, rotation in degrees. */
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  shadow: boolean
  visible: boolean
  flipX?: boolean
  /** Part of the logo trimmed away. x, y, width and height describe the whole, uncropped image. */
  crop?: Crop
}

/** 'background', 'decor', 'text', a speaker's id (`spk_…`), an element's id (`stk_…`), an extra text's id (`txt_…`) or a bug's id (`bug_…`). */
export type LayerId = string

export interface CanvasDimensions {
  width: number
  height: number
}

export interface ThumbnailProject {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  version: number
  /** Show preset used for this project, for export naming. */
  showPresetName?: string
  canvas: CanvasDimensions
  background: BackgroundState
  /** 1–4 speakers, ordered left to right on the thumbnail. */
  speakers: SpeakerState[]
  layoutId: string
  text: TextLayerState
  /** Missing on projects saved before the Graphics layer existed. */
  decor?: DecorState
  /** Missing on projects saved before elements existed. */
  stickers?: StickerState[]
  /** Extra text blocks besides the headline; missing on older projects. */
  textLayers?: ExtraTextState[]
  /** Logos / bugs; missing on older projects. */
  bugs?: BugState[]
  layerOrder: LayerId[]
  /** Names the user gave layers in the Layers panel, by layer id; missing means the default name. */
  layerNames?: Record<LayerId, string>
}

/** Where auto-frame aims a speaker's detected person: centre point and height, in canvas px. */
export interface SlotFrame {
  centerX: number
  centerY: number
  personHeight: number
}

/** A rectangle of the canvas in canvas px. */
export interface PanelRect {
  x: number
  y: number
  width: number
  height: number
}

export interface SlotLayout {
  /** Default placement when there's no cutout to auto-frame from. */
  transform: TransformState
  frame: SlotFrame
  /** When set, the speaker is clipped to this rectangle, like a video panel in a stacked layout. */
  panel?: PanelRect
}

export interface LayoutPreset {
  id: string
  name: string
  description?: string
  speakerCount: number
  /** One per speaker, left to right. */
  slots: SlotLayout[]
  textStyleAndPosition: Omit<TextLayerState, 'text'> & { defaultText?: string }
}
