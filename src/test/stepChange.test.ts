// Selkeä, Messages: Undo and Redo name what they changed, and what changed flashes once.
import { expect, it } from 'vitest'
import { stepChange } from '../modules/thumbnail/stepChange'
import { addTextLayer, clearSpeakerImage, createDefaultProject, createTextLayer, removeTextLayer, reorderLayers } from '../modules/thumbnail/thumbnailState'

const project = createDefaultProject()
const speakers = project.speakers.map((speaker) => speaker.id)

it('names the one layer that changed', () => {
  const next = { ...project, text: { ...project.text, fillColor: '#123456' } }
  expect(stepChange(project, next)).toEqual({ what: 'change to Headline text', layers: ['text'] })
  expect(stepChange(project, { ...project, background: { ...project.background, color: '#123456' } }).layers).toEqual(['background'])
  expect(stepChange(project, { ...project, layerNames: { text: 'Title' } })).toEqual({ what: 'change to Title', layers: ['text'] })
})
it('names what was added and what was deleted', () => {
  const text = { ...createTextLayer(project), text: 'Part 2' }
  const more = addTextLayer(project, text)
  expect(stepChange(project, more)).toEqual({ what: 'adding Part 2', layers: [text.id] })
  expect(stepChange(more, removeTextLayer(more, text.id))).toEqual({ what: 'deleting Part 2', layers: [text.id] })
})
it('tells a deleted photo by its speaker', () => {
  const full = { ...project, speakers: project.speakers.map((s, i) => (i ? s : { ...s, sourceImageUrl: 'data:,x' })) }
  expect(stepChange(full, clearSpeakerImage(full, speakers[0])).layers).toEqual([speakers[0]])
})
it('counts the layers when there are many', () => {
  const next = {
    ...project,
    speakers: project.speakers.map((s) => ({ ...s, visible: !s.visible })),
    text: { ...project.text, visible: false },
    background: { ...project.background, color: '#123456' },
  }
  expect(stepChange(project, next).what).toBe('change to 4 layers')
})
it('says so when only the order or the picture itself changed', () => {
  expect(stepChange(project, reorderLayers(project, [...project.layerOrder].reverse()))).toEqual({ what: 'layer order', layers: [] })
  expect(stepChange(project, { ...project, canvas: { ...project.canvas, width: 999 } })).toEqual({ what: 'picture settings', layers: [] })
})
it('passes over a copy that says the same', () => {
  expect(stepChange(project, structuredClone(project)).layers).toEqual([])
})
