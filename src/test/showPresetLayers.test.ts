import { describe, it, expect } from 'vitest'
import {
  applyShowPresetToProject,
  createShowPresetFromProject,
  DEFAULT_SHOW_PRESETS,
} from '../modules/shows/showPreferences'
import {
  addBug,
  addTextLayer,
  createBug,
  createDefaultProject,
  createTextLayer,
  updateBug,
  updateTextLayer,
} from '../modules/thumbnail/thumbnailState'

function showProject() {
  let p = createDefaultProject('Show')
  p = updateTextLayer(p, { text: 'MY HEADLINE', lineHeight: 1.05, slant: 8, fillColor: '#ff0' })
  p = addBug(p, createBug(p, 'data:,logo', 'Channel logo', 200, 100, 'bug_a'))
  p = updateBug(p, 'bug_a', { x: 1100, y: 80, width: 220, height: 110, opacity: 0.6, rotation: 5, shadow: true })
  p = addTextLayer(p, {
    ...createTextLayer(p, 'txt_a'),
    text: 'GUEST NAME',
    fontSize: 52,
    transform: { x: 300, y: 600, scaleX: 1, scaleY: 1, rotation: -3 },
  })
  return p
}

const roundTrip = (project = showProject(), into = createDefaultProject('Next')) =>
  applyShowPresetToProject(into, JSON.parse(JSON.stringify(createShowPresetFromProject('Show', project))))

describe('show presets keep logos', () => {
  it('saves a logo with its image, size, place and opacity', () => {
    const [bug] = roundTrip().bugs ?? []
    expect(bug).toMatchObject({
      name: 'Channel logo',
      imageUrl: 'data:,logo',
      x: 1100,
      y: 80,
      width: 220,
      height: 110,
      opacity: 0.6,
      rotation: 5,
      shadow: true,
      visible: true,
    })
  })

  it('gives the applied logo a new id and puts it on the canvas', () => {
    const applied = roundTrip()
    expect(applied.bugs).toHaveLength(1)
    expect(applied.bugs![0].id).not.toBe('bug_a')
    expect(applied.layerOrder).toContain(applied.bugs![0].id)
  })
})

describe('show presets keep text layers and their words', () => {
  it('saves an extra text with its words, look and place', () => {
    const applied = roundTrip()
    expect(applied.textLayers).toHaveLength(1)
    expect(applied.textLayers![0]).toMatchObject({
      text: 'GUEST NAME',
      fontSize: 52,
      transform: { x: 300, y: 600, rotation: -3 },
    })
    expect(applied.textLayers![0].id).not.toBe('txt_a')
    expect(applied.layerOrder).toContain(applied.textLayers![0].id)
  })

  it('saves the headline words and every style field, not only the basic ones', () => {
    const { text } = roundTrip()
    expect(text).toMatchObject({ text: 'MY HEADLINE', lineHeight: 1.05, slant: 8, fillColor: '#ff0' })
  })
})

describe('applying a show to a project that already has layers', () => {
  it('replaces the project layers with the show ones', () => {
    let into = createDefaultProject('Next')
    into = addBug(into, createBug(into, 'data:,old', 'Old logo', 10, 10, 'bug_old'))
    into = addTextLayer(into, createTextLayer(into, 'txt_old'))
    const applied = roundTrip(showProject(), into)
    expect(applied.bugs!.map((b) => b.name)).toEqual(['Channel logo'])
    expect(applied.textLayers!.map((t) => t.text)).toEqual(['GUEST NAME'])
    expect(applied.layerOrder).not.toContain('bug_old')
    expect(applied.layerOrder).not.toContain('txt_old')
  })

  it('a show saved with no logos clears the project logos', () => {
    let into = createDefaultProject('Next')
    into = addBug(into, createBug(into, 'data:,old', 'Old logo', 10, 10, 'bug_old'))
    const applied = roundTrip(createDefaultProject('Bare show'), into)
    expect(applied.bugs ?? []).toHaveLength(0)
  })

  it('a built-in show leaves the project logos, extra texts and headline words alone', () => {
    let into = showProject()
    into = { ...into, text: { ...into.text, text: 'KEEP ME' } }
    const applied = applyShowPresetToProject(into, DEFAULT_SHOW_PRESETS[0])
    expect(applied.bugs).toHaveLength(1)
    expect(applied.textLayers).toHaveLength(1)
    expect(applied.text.text).toBe('KEEP ME')
  })

  it('a show saved before layers were kept leaves the project layers alone', () => {
    const old = createShowPresetFromProject('Old', createDefaultProject('Old'))
    delete old.bugs
    delete old.textLayers
    const applied = applyShowPresetToProject(showProject(), old)
    expect(applied.bugs).toHaveLength(1)
    expect(applied.textLayers).toHaveLength(1)
  })
})

describe('applying a show on another canvas size', () => {
  it('scales the place of logos and texts to the new canvas', () => {
    const preset = JSON.parse(JSON.stringify(createShowPresetFromProject('Show', showProject())))
    const half = createDefaultProject('Small')
    half.canvas = { width: preset.canvas.width / 2, height: preset.canvas.height / 2 }
    const applied = applyShowPresetToProject(half, preset)
    expect(applied.bugs![0]).toMatchObject({ x: 550, y: 40, width: 110, height: 55 })
    expect(applied.textLayers![0].transform).toMatchObject({ x: 150, y: 300 })
  })
})
