import type { BugState, ExtraTextState, TextLayerState } from './thumbnail'

export interface ShowBackgroundPreference {
  type: 'solid' | 'image' | 'gradient'
  color: string
  imageUrl?: string | null
  gradient?: { colors: string[]; angle: number; type?: 'linear' | 'radial' } | null
  imageBlur?: number
  imageDarken?: number
  vignette?: number
}

/**
 * The headline's look, and for presets saved from a project also its words and place
 * (`text`, `transform`) and every other style field. Built-in presets carry the basic style only.
 */
export interface ShowTextPreference extends Partial<TextLayerState> {
  fontFamily: string
  fontSize: number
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
  positionY?: number
}

export interface ShowSpeakerTransform {
  x: number
  y: number
  scale: number
  rotation: number
  flipX?: boolean
}

export interface ShowPreferences {
  id: string
  name: string
  /** 1–4. */
  speakerCount: number
  background: ShowBackgroundPreference
  text: ShowTextPreference
  /** Left to right; missing entries fall back to the layout's slot positions. */
  speakerTransforms?: ShowSpeakerTransform[]
  /** Left to right, e.g. a recurring host's name. */
  speakerNames?: string[]
  /** Canvas the positions were saved on; placements are scaled when applied to another size. */
  canvas?: { width: number; height: number }
  /** Extra text blocks with their words, look and place. Missing means: leave the project's as they are. */
  textLayers?: ExtraTextState[]
  /** Logos with their image, size, place and opacity. Missing means: leave the project's as they are. */
  bugs?: BugState[]
  defaultTitleTemplate?: string
  createdAt?: string
  updatedAt?: string
}
