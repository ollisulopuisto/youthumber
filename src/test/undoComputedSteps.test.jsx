import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'
import { backgroundRemover } from '../services/background-removal'
import { compositeFromDataUrls } from '../services/background-removal/composite'
import { listStoredProjects, loadProjectFromStorage, saveProjectToStorage } from '../modules/thumbnail/thumbnailStorage'

// What the app works out for an edit (a cutout, its place) is part of that edit: one Undo
// takes back both, and what was only ever progress is never a step.
const canvas = vi.hoisted(() => ({ props: null }))
vi.mock('../modules/thumbnail/thumbnailStorage', () => ({
  listStoredProjects: vi.fn(),
  loadProjectFromStorage: vi.fn(),
  saveProjectToStorage: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../components/ThumbnailEditor/ThumbnailStudioCanvas', () => ({
  default: function Canvas(props) {
    canvas.props = props
    return null
  },
}))
vi.mock('../services/background-removal/composite', async (original) => ({
  ...(await original()),
  compositeFromDataUrls: vi.fn(),
}))
// Always finds the same new place, so that a removal moves the speaker too.
vi.mock('../modules/thumbnail/autoFrame', async (original) => ({
  ...(await original()),
  autoFrameSpeaker: async () => ({ x: 111, y: 222, scaleX: 0.5, scaleY: 0.5 }),
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host, id, finishRemoval, report, waiting
beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ presets: [] }) }))
  // jsdom loads no pictures; a chosen photo is measured before it goes into the project.
  vi.stubGlobal('Image', class {
    naturalWidth = 100
    naturalHeight = 100
    set src(_url) { queueMicrotask(() => this.onload?.()) }
  })
  vi.spyOn(backgroundRemover, 'remove').mockImplementation((_url, options) => {
    report = options.onProgress
    return new Promise((resolve) => { finishRemoval = (image = 'data:,cut') => resolve({ image, mask: 'data:,mask' }) })
  })
  waiting = []
  compositeFromDataUrls.mockImplementation(
    (_source, _mask, { feather }) => new Promise((resolve) => waiting.push(() => resolve(`data:,feather-${feather}`)))
  )
  const project = createDefaultProject('Two')
  id = project.speakers[0].id
  project.speakers[0].sourceImageUrl = 'data:,photo'
  listStoredProjects.mockResolvedValue([{ id: project.id }])
  loadProjectFromStorage.mockResolvedValue(project)
  localStorage.setItem('whats-new-seen', '99.12.31.1')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => { root.render(h(App)) })
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const speaker = () => canvas.props.project.speakers.find((s) => s.id === id)
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })
const button = (label) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === label || b.getAttribute('aria-label') === label)
async function click(label) {
  await act(async () => button(label).click())
  await settle()
}
async function removeBackground() {
  await click('Remove background')
  await act(async () => { report(40, 'Cutting'); report(100, 'Complete') })
  await act(async () => finishRemoval())
  await settle()
}
async function feather(value) {
  const input = [...host.querySelectorAll('input[type="range"]')].find((i) => i.max === '20' && i.step === '1')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(value))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const nextComposite = async () => {
  await act(async () => waiting.shift()())
  await settle()
}

describe('Undo after the app has worked something out', () => {
  it('takes back a background removal and its placing in one step', async () => {
    const before = speaker()
    await removeBackground()
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,cut', transform: { x: 111 } })
    await click('Undo')
    expect(speaker()).toEqual(before)
    expect(button('Undo').disabled).toBe(true)
    expect(button('Remove background')).toBeTruthy()
    await click('Redo')
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,cut', transform: { x: 111 } })
  })

  it('shows the progress on the card, and never saves it', async () => {
    await click('Remove background')
    await act(async () => report(40, 'Cutting'))
    expect(host.textContent).toContain('40%')
    expect(button('Remove background')).toBeUndefined()
    expect(button('Undo').disabled).toBe(true)
    await click('Save')
    expect(JSON.stringify(saveProjectToStorage.mock.calls.at(-1)[0])).not.toContain('Cutting')
    await act(async () => finishRemoval())
    await settle()
    expect(host.textContent).not.toContain('Cutting')
    expect(button('Re-run remover')).toBeTruthy()
  })

  it('offers the removal again after it failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    backgroundRemover.remove.mockRejectedValueOnce(new Error('no engine'))
    await click('Remove background')
    expect(button('Remove background')).toBeTruthy()
    expect(button('Undo').disabled).toBe(true)
  })

  it('does not put the old photo\'s cutout on a photo chosen meanwhile', async () => {
    await click('Remove background')
    const input = host.querySelector('input[type="file"][accept="image/jpeg,image/png,image/webp"]')
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['new'], 'new.png', { type: 'image/png' })] })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await settle()
    expect(button('Remove background')).toBeTruthy()
    await act(async () => finishRemoval())
    await settle()
    expect(speaker().cutoutUrl).toBeNull()
  })

  it.each(['old first', 'new first'])('keeps overlapping removals with their photos (%s)', async (order) => {
    await click('Remove background')
    const finishOld = finishRemoval
    const input = host.querySelector('input[type="file"][accept="image/jpeg,image/png,image/webp"]')
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['new'], 'new.png', { type: 'image/png' })] })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await settle()
    const newSource = speaker().sourceImageUrl
    expect(newSource).not.toBe('data:,photo')
    await click('Remove background')
    const finishNew = finishRemoval
    expect(finishNew).not.toBe(finishOld)
    expect(backgroundRemover.remove.mock.calls.map(([url]) => url)).toEqual(['data:,photo', newSource])
    await act(async () => report(40, 'Cutting new photo'))

    const finish = async (resolve, image) => {
      await act(async () => resolve(image))
      await settle()
    }
    if (order === 'old first') {
      await finish(finishOld, 'data:,old-cut')
      expect(speaker().cutoutUrl).toBeNull()
      expect(host.textContent).toContain('40%')
      await finish(finishNew, 'data:,new-cut')
    } else {
      await finish(finishNew, 'data:,new-cut')
      expect(speaker().cutoutUrl).toBe('data:,new-cut')
      await finish(finishOld, 'data:,old-cut')
    }
    expect(speaker()).toMatchObject({ sourceImageUrl: newSource, cutoutUrl: 'data:,new-cut' })
    expect(host.textContent).not.toContain('40%')
  })

  it('takes back a mask slider and the cutout made for it in one step', async () => {
    await removeBackground()
    await act(async () => canvas.props.onSelectLayer(id))
    await feather(3)
    await nextComposite()
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,feather-3', maskOptions: { feather: 3 } })
    await feather(5)
    await nextComposite()
    await click('Undo')
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,feather-3', maskOptions: { feather: 3 } })
    await click('Undo')
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,cut' })
    expect(speaker().maskOptions?.feather ?? 0).toBe(0)
  })

  it('keeps each cutout with the slider position it was made for, however late it comes', async () => {
    await removeBackground()
    await act(async () => canvas.props.onSelectLayer(id))
    await feather(3)
    await feather(4)
    await nextComposite() // for 3, while the slider is at 4: shown until its own is ready
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,feather-3', maskOptions: { feather: 4 } })
    await act(async () => canvas.props.onUpdateSpeakerTransform(id, { x: 500 }))
    await nextComposite() // for 4, after the speaker was moved
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,feather-4', transform: { x: 500 } })
    await click('Undo') // the move
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,feather-4', maskOptions: { feather: 4 } })
    await click('Undo')
    expect(speaker()).toMatchObject({ cutoutUrl: 'data:,feather-3', maskOptions: { feather: 3 } })
  })
})
