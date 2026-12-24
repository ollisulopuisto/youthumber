import { expect, it } from 'vitest'
import { createExportFilename } from '../modules/thumbnail/exportFilename'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

const project = (changes = {}) => ({ ...createDefaultProject('Episode 12', 2), ...changes })
const withText = (text: string, visible = true) => ({ text: { ...project().text, text, visible } })

it('names the file after the show, the episode and the headline, then size and format', () => {
  const p = project({ showPresetName: 'Night Talk', ...withText('BIG NEWS') })
  expect(createExportFilename(p, 1920, 1080, 'jpeg')).toBe('Night-Talk-Episode-12-BIG-NEWS-1920x1080.jpg')
  expect(createExportFilename(p, 1280, 720, 'png')).toBe('Night-Talk-Episode-12-BIG-NEWS-1280x720.png')
})

it('says the same thing once, whatever its case', () => {
  const p = project({ showPresetName: 'episode 12', ...withText('EPISODE 12') })
  expect(createExportFilename(p, 1280, 720)).toBe('episode-12-1280x720.jpg')
})

it('leaves out what is hidden and the name nobody chose', () => {
  expect(createExportFilename(project(withText('SECRET', false)), 1280, 720)).toBe('Episode-12-1280x720.jpg')
  expect(createExportFilename(project({ name: 'YouTube Thumbnail', ...withText('', false) }), 1280, 720)).toBe('1280x720.jpg')
})

it('has no character a file system refuses', () => {
  const name = createExportFilename(project({ name: 'a/b\\c:d*e?"f"<g>|h', ...withText('x\n\ty') }), 1280, 720)
  expect(name).toBe('a-b-c-d-e-f-g-h-x-y-1280x720.jpg')
})

it('stays at 150 characters and keeps the size and the format', () => {
  const name = createExportFilename(project(withText('word '.repeat(80))), 1920, 1080, 'png')
  expect(name.length).toBeLessThanOrEqual(150)
  expect(name.length).toBeGreaterThan(140)
  expect(name).toMatch(/[a-z]-1920x1080\.png$/)
})
