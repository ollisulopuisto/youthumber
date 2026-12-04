import type { ShowPreferences, ShowSpeakerTransform } from '../../types/showPreset'
import type { ThumbnailProject } from '../../types/thumbnail'
import { newBugId, newTextLayerId, setSpeakerCount } from '../thumbnail/thumbnailState'
import { resolveBaseUrl, parseErrorResponse } from '../../services/backend'

const SHOW_PRESETS_STORAGE_KEY = 'yt_thumb_show_presets'

export const DEFAULT_SHOW_PRESETS: ShowPreferences[] = [
  {
    id: 'preset_dual_debate',
    name: 'Dual Speaker Debate',
    speakerCount: 2,
    background: { type: 'solid', color: '#0f172a' },
    text: {
      fontFamily: 'Montserrat',
      fontSize: 68,
      fontWeight: '900',
      textAlign: 'center',
      fillColor: '#FACC15',
      strokeColor: '#000000',
      strokeWidth: 6,
      shadowColor: 'rgba(0,0,0,0.9)',
      shadowBlur: 16,
      shadowOffsetX: 4,
      shadowOffsetY: 6,
    },
    speakerTransforms: [
      { x: 320, y: 440, scale: 0.9, rotation: 0 },
      { x: 960, y: 440, scale: 0.9, rotation: 0 },
    ],
  },
  {
    id: 'preset_solo_breakdown',
    name: 'Solo Deep Dive',
    speakerCount: 1,
    background: { type: 'solid', color: '#1e1b4b' },
    text: {
      fontFamily: 'Bebas Neue',
      fontSize: 84,
      fontWeight: 'bold',
      textAlign: 'center',
      fillColor: '#FFFFFF',
      strokeColor: '#DC2626',
      strokeWidth: 5,
      shadowColor: 'rgba(0,0,0,0.85)',
      shadowBlur: 14,
      shadowOffsetX: 3,
      shadowOffsetY: 5,
    },
    speakerTransforms: [{ x: 640, y: 430, scale: 1.1, rotation: 0 }],
  },
  {
    id: 'preset_interview_spotlight',
    name: 'Interview Spotlight',
    speakerCount: 2,
    background: { type: 'solid', color: '#18181b' },
    text: {
      fontFamily: 'Impact',
      fontSize: 76,
      fontWeight: 'bold',
      textAlign: 'center',
      fillColor: '#38BDF8',
      strokeColor: '#0F172A',
      strokeWidth: 6,
      shadowColor: 'rgba(0,0,0,0.9)',
      shadowBlur: 20,
      shadowOffsetX: 4,
      shadowOffsetY: 8,
    },
    speakerTransforms: [
      { x: 260, y: 460, scale: 0.8, rotation: -3 },
      { x: 980, y: 410, scale: 1.05, rotation: 2 },
    ],
  },
  {
    id: 'preset_three_panel',
    name: 'Three-Way Panel',
    speakerCount: 3,
    background: { type: 'solid', color: '#0f172a' },
    text: {
      fontFamily: 'Montserrat',
      fontSize: 64,
      fontWeight: '900',
      textAlign: 'center',
      fillColor: '#FACC15',
      strokeColor: '#000000',
      strokeWidth: 6,
      shadowColor: 'rgba(0,0,0,0.9)',
      shadowBlur: 16,
      shadowOffsetX: 4,
      shadowOffsetY: 6,
    },
    speakerTransforms: [
      { x: 213, y: 440, scale: 0.72, rotation: -2 },
      { x: 640, y: 430, scale: 0.8, rotation: 0 },
      { x: 1067, y: 440, scale: 0.72, rotation: 2 },
    ],
  },
  {
    id: 'preset_four_roundtable',
    name: 'Four-Way Roundtable',
    speakerCount: 4,
    background: { type: 'solid', color: '#1c1917' },
    text: {
      fontFamily: 'Bebas Neue',
      fontSize: 84,
      fontWeight: 'bold',
      textAlign: 'center',
      fillColor: '#FFFFFF',
      strokeColor: '#EA580C',
      strokeWidth: 5,
      shadowColor: 'rgba(0,0,0,0.85)',
      shadowBlur: 14,
      shadowOffsetX: 3,
      shadowOffsetY: 5,
    },
    speakerTransforms: [
      { x: 160, y: 440, scale: 0.55, rotation: -2 },
      { x: 480, y: 440, scale: 0.55, rotation: 1 },
      { x: 800, y: 440, scale: 0.55, rotation: -1 },
      { x: 1120, y: 440, scale: 0.55, rotation: 2 },
    ],
  },
]

/** v1 stored transforms as `{ speaker1, speaker2 }`; v2 uses a left-to-right array. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function migrateShowPreset(raw: any): ShowPreferences {
  const transforms = raw.speakerTransforms
  if (!transforms || Array.isArray(transforms)) return raw as ShowPreferences
  return {
    ...raw,
    speakerTransforms: [transforms.speaker1, transforms.speaker2].filter(
      Boolean
    ) as ShowSpeakerTransform[],
  }
}

function readCustomPresets(): ShowPreferences[] {
  const raw = localStorage.getItem(SHOW_PRESETS_STORAGE_KEY)
  return raw ? (JSON.parse(raw) as unknown[]).map(migrateShowPreset) : []
}

export function loadShowPresets(): ShowPreferences[] {
  try {
    return [...readCustomPresets(), ...DEFAULT_SHOW_PRESETS]
  } catch {
    return [...DEFAULT_SHOW_PRESETS]
  }
}

export function saveShowPreset(preset: ShowPreferences): void {
  try {
    const updated = readCustomPresets().filter((p) => p.id !== preset.id)
    updated.unshift({ ...preset, updatedAt: new Date().toISOString() })
    localStorage.setItem(SHOW_PRESETS_STORAGE_KEY, JSON.stringify(updated))
  } catch (err) {
    console.error('Failed to save show preset to localStorage', err)
  }
}

export function deleteShowPreset(id: string): void {
  try {
    const updated = readCustomPresets().filter((p) => p.id !== id)
    localStorage.setItem(SHOW_PRESETS_STORAGE_KEY, JSON.stringify(updated))
  } catch (err) {
    console.error('Failed to delete show preset from localStorage', err)
  }
}

async function requestPresetApi(path = '', init?: RequestInit): Promise<ShowPreferences[]> {
  const response = await fetch(`${resolveBaseUrl()}/show-presets${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!response.ok) throw new Error(await parseErrorResponse(response))
  const data = await response.json()
  return Array.isArray(data.presets) ? data.presets.map(migrateShowPreset) : []
}

/** Load from the app's persistent backend store, migrating legacy browser presets once. */
export async function loadShowPresetsPersistent(): Promise<ShowPreferences[]> {
  let presets = await requestPresetApi()
  if (presets.length === 0) {
    try {
      const legacy = readCustomPresets()
      for (const preset of [...legacy].reverse()) {
        presets = await requestPresetApi('', {
          method: 'POST',
          body: JSON.stringify({ preset }),
        })
      }
    } catch {
      // Browser storage is optional; the backend store remains authoritative.
    }
  }
  return [...presets, ...DEFAULT_SHOW_PRESETS]
}

export async function saveShowPresetPersistent(preset: ShowPreferences): Promise<void> {
  await requestPresetApi('', { method: 'POST', body: JSON.stringify({ preset }) })
  // Keep browser storage in sync where available, without making it a requirement.
  try { saveShowPreset(preset) } catch { /* optional browser cache */ }
}

export async function deleteShowPresetPersistent(id: string): Promise<void> {
  await requestPresetApi(`/${encodeURIComponent(id)}`, { method: 'DELETE' })
  try { deleteShowPreset(id) } catch { /* optional browser cache */ }
}

export function applyShowPresetToProject(
  project: ThumbnailProject,
  preset: ShowPreferences
): ThumbnailProject {
  const resized = setSpeakerCount(project, preset.speakerCount)
  const { transform: _place, visible: _visible, ...headlineStyle } = preset.text

  const base: ThumbnailProject = {
    ...resized,
    showPresetName: preset.name,
    updatedAt: new Date().toISOString(),
    background: {
      ...resized.background,
      type: preset.background.type || 'solid',
      color: preset.background.color || resized.background.color,
      imageUrl: preset.background.imageUrl ?? resized.background.imageUrl,
      gradient: preset.background.gradient ?? resized.background.gradient,
      imageBlur: preset.background.imageBlur ?? resized.background.imageBlur,
      imageDarken: preset.background.imageDarken ?? resized.background.imageDarken,
      vignette: preset.background.vignette ?? resized.background.vignette,
    },
    speakers: resized.speakers.map((speaker, i) => {
      const t = preset.speakerTransforms?.[i]
      return {
        ...speaker,
        visible: true,
        name: preset.speakerNames?.[i] || speaker.name,
        transform: t
          ? {
              ...speaker.transform,
              x: t.x,
              y: t.y,
              scaleX: t.scale,
              scaleY: t.scale,
              rotation: t.rotation,
              flipX: t.flipX ?? speaker.transform.flipX,
            }
          : speaker.transform,
      }
    }),
    text: {
      ...resized.text,
      // Every field the show has (a saved show keeps all of the headline's look and its words).
      // The place stays with the layout, which knows the canvas.
      ...definedOnly(headlineStyle),
    },
  }

  return applyShowLayers(base, preset)
}

/** The show's own keys with their values; `undefined` would otherwise wipe the project's. */
function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>
}

/**
 * Logos and extra texts come from the show when it has them (a show saved with none clears the
 * project's), with new ids and their place scaled if the canvas is another size. A show without
 * the fields (built-in, or saved before layers were kept) leaves the project's alone.
 */
function applyShowLayers(project: ThumbnailProject, preset: ShowPreferences): ThumbnailProject {
  const rx = project.canvas.width / (preset.canvas?.width ?? project.canvas.width)
  const ry = project.canvas.height / (preset.canvas?.height ?? project.canvas.height)
  const size = Math.min(rx, ry)
  let next = project

  if (preset.textLayers) {
    const old = new Set((next.textLayers ?? []).map((t) => t.id))
    const copies = preset.textLayers.map((t) => ({
      ...t,
      id: newTextLayerId(),
      transform: { ...t.transform, x: t.transform.x * rx, y: t.transform.y * ry },
    }))
    next = {
      ...next,
      textLayers: copies,
      layerOrder: [...next.layerOrder.filter((id) => !old.has(id)), ...copies.map((c) => c.id)],
    }
  }

  if (preset.bugs) {
    const old = new Set((next.bugs ?? []).map((b) => b.id))
    const copies = preset.bugs.map((b) => ({
      ...b,
      id: newBugId(),
      x: b.x * rx,
      y: b.y * ry,
      width: b.width * size,
      height: b.height * size,
    }))
    next = {
      ...next,
      bugs: copies,
      layerOrder: [...next.layerOrder.filter((id) => !old.has(id)), ...copies.map((c) => c.id)],
    }
  }
  return next
}

export function createShowPresetFromProject(
  name: string,
  project: ThumbnailProject
): ShowPreferences {
  const now = new Date().toISOString()
  return {
    id: `show_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    speakerCount: project.speakers.length,
    background: {
      type: project.background.type,
      color: project.background.color,
      imageUrl: project.background.imageUrl,
      gradient: project.background.gradient,
      imageBlur: project.background.imageBlur,
      imageDarken: project.background.imageDarken,
      vignette: project.background.vignette,
    },
    // The whole headline: look, words and place (an unlisted field would be lost on save).
    text: { ...project.text },
    canvas: { width: project.canvas.width, height: project.canvas.height },
    textLayers: (project.textLayers ?? []).map((t) => ({ ...t, transform: { ...t.transform } })),
    bugs: (project.bugs ?? []).map((b) => ({ ...b })),
    speakerTransforms: project.speakers.map((s) => ({
      x: s.transform.x,
      y: s.transform.y,
      scale: s.transform.scaleX,
      rotation: s.transform.rotation,
      flipX: s.transform.flipX,
    })),
    speakerNames: project.speakers.map((s) => s.name),
    createdAt: now,
    updatedAt: now,
  }
}
