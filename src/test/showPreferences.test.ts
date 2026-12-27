import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  loadShowPresetsPersistent,
  saveShowPresetPersistent,
  deleteShowPresetPersistent,
  applyShowPresetToProject,
  createShowPresetFromProject,
} from '../modules/shows/showPreferences'
import {
  createDefaultProject,
  renameSpeaker,
  setSpeakerSource,
} from '../modules/thumbnail/thumbnailState'
import type { ShowPreferences } from '../types/showPreset'

const TEXT: ShowPreferences['text'] = {
  fontFamily: 'Impact',
  fontSize: 90,
  fontWeight: '900',
  textAlign: 'center',
  fillColor: '#38BDF8',
  strokeColor: '#000000',
  strokeWidth: 6,
}

/** The app's own store of shows, as the engine answers for it. */
function engineStore() {
  let shows: ShowPreferences[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') shows = [JSON.parse(init.body as string).preset, ...shows]
    if (init?.method === 'DELETE') shows = shows.filter((show) => !url.endsWith(`/${show.id}`))
    return new Response(JSON.stringify({ presets: shows }))
  }))
}

describe('Per-Show Saved Preferences', () => {
  beforeEach(() => {
    localStorage.clear()
    engineStore()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('provides default show presets for one and two speakers', async () => {
    const presets = await loadShowPresetsPersistent()
    expect(presets.some((p) => p.speakerCount === 1)).toBe(true)
    expect(presets.some((p) => p.speakerCount === 2)).toBe(true)
  })

  it('saves, reloads and deletes custom show presets', async () => {
    const show: ShowPreferences = {
      id: 'show_tech_talk',
      name: 'Tech Talk Live',
      speakerCount: 3,
      background: { type: 'solid', color: '#0f172a' },
      text: TEXT,
      speakerNames: ['Olli', 'Anna', 'Pekka'],
    }

    await saveShowPresetPersistent(show)
    const found = (await loadShowPresetsPersistent()).find((p) => p.id === 'show_tech_talk')
    expect(found?.speakerNames).toEqual(['Olli', 'Anna', 'Pekka'])

    await deleteShowPresetPersistent('show_tech_talk')
    expect((await loadShowPresetsPersistent()).some((p) => p.id === 'show_tech_talk')).toBe(false)
  })

  it('moves v1 presets left in the browser to the engine, with speaker1/speaker2 transforms', async () => {
    localStorage.setItem(
      'yt_thumb_show_presets',
      JSON.stringify([
        {
          id: 'old_show',
          name: 'Old Show',
          speakerCount: 2,
          background: { type: 'solid', color: '#000' },
          text: TEXT,
          speakerTransforms: {
            speaker1: { x: 300, y: 440, scale: 0.9, rotation: 0 },
            speaker2: { x: 980, y: 440, scale: 0.9, rotation: 0 },
          },
        },
      ])
    )

    const old = (await loadShowPresetsPersistent()).find((p) => p.id === 'old_show')

    expect(old?.speakerTransforms).toEqual([
      { x: 300, y: 440, scale: 0.9, rotation: 0 },
      { x: 980, y: 440, scale: 0.9, rotation: 0 },
    ])
  })

  it('applies a show preset: speaker count, names, placement, background and typography', () => {
    let project = createDefaultProject('My Episode')
    project = setSpeakerSource(project, project.speakers[0].id, 'photo1')

    const show: ShowPreferences = {
      id: 'panel',
      name: 'Panel',
      speakerCount: 3,
      background: { type: 'solid', color: '#1e1b4b' },
      text: TEXT,
      speakerNames: ['Olli', 'Anna', 'Pekka'],
      speakerTransforms: [{ x: 200, y: 440, scale: 0.7, rotation: 0 }],
    }

    const applied = applyShowPresetToProject(project, show)

    expect(applied.speakers.map((s) => s.name)).toEqual(['Olli', 'Anna', 'Pekka'])
    expect(applied.speakers[0].sourceImageUrl).toBe('photo1')
    expect(applied.speakers[0].transform).toMatchObject({ x: 200, scaleX: 0.7, scaleY: 0.7 })
    expect(applied.background.color).toBe('#1e1b4b')
    expect(applied.text.fontFamily).toBe('Impact')
  })

  it('applying a one-speaker show drops the other speakers', () => {
    const show: ShowPreferences = {
      id: 'solo',
      name: 'Solo',
      speakerCount: 1,
      background: { type: 'solid', color: '#000' },
      text: TEXT,
    }

    expect(applyShowPresetToProject(createDefaultProject(), show).speakers).toHaveLength(1)
  })

  it('round-trips photo blur, darken and vignette through a show preset', () => {
    const project = createDefaultProject('Styled')
    project.background = {
      ...project.background,
      type: 'image',
      imageUrl: 'data:image/jpeg;base64,studio',
      imageBlur: 16,
      imageDarken: 0.35,
      vignette: 0.5,
    }

    const preset = createShowPresetFromProject('Studio look', project)
    const applied = applyShowPresetToProject(createDefaultProject('Next episode'), preset)

    expect(applied.background).toMatchObject({ imageBlur: 16, imageDarken: 0.35, vignette: 0.5 })
  })

  it('takes the names of a show, but not the host and guest an older one was saved with', () => {
    const project = createDefaultProject('Live', 3)
    const preset = { ...createShowPresetFromProject('Friday', project), speakerNames: ['Olli', 'Guest', 'Vieras 2'] }
    expect(applyShowPresetToProject(project, preset).speakers.map((s) => s.name)).toEqual(['Olli', 'Person 2', 'Person 3'])
  })

  it('creates a show preset from a project, including count and names', () => {
    let project = createDefaultProject('Custom Live', 3)
    project = renameSpeaker(project, project.speakers[0].id, 'Olli')
    project = { ...project, text: { ...project.text, fontFamily: 'Anton' } }

    const preset = createShowPresetFromProject('Friday Live', project)

    expect(preset.speakerCount).toBe(3)
    expect(preset.speakerNames).toEqual(['Olli', 'Person 2', 'Person 3'])
    expect(preset.speakerTransforms).toHaveLength(3)
    expect(preset.text.fontFamily).toBe('Anton')
  })
})
