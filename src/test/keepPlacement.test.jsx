import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'
import { computePersonFrame } from '../modules/thumbnail/autoFrame'
import { defaultRemoverRegistry } from '../services/background-removal'
import { listStoredProjects, loadProjectFromStorage } from '../modules/thumbnail/thumbnailStorage'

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

const OLD = { width: 1000, height: 800, nx1: 0.4, ny1: 0.25, nx2: 0.6, ny2: 0.75 }
const NEW = { width: 3000, height: 4000, nx1: 0.1, ny1: 0.2, nx2: 0.5, ny2: 0.9 }
const SECOND = { width: 3000, height: 4000, nx1: 0.5, ny1: 0.4, nx2: 0.9, ny2: 0.8 }

/** While an array, cutouts stay loading until its callbacks are run. */
let heldImages = null

/** jsdom draws nothing: images report the size, and the canvas the alpha box, of their fixture. */
function stubImages() {
  vi.stubGlobal('Image', class {
    set src(url) {
      this.box = url.includes('second') ? SECOND : url.includes('new') ? NEW : OLD
      this.naturalWidth = this.box.width
      this.naturalHeight = this.box.height
      const loaded = () => this.onload?.()
      if (heldImages && url.includes('cut-')) heldImages.push(loaded)
      else queueMicrotask(loaded)
    }
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    let box
    return {
      drawImage: (img) => { box = img.box },
      getImageData: (_x, _y, w, height) => {
        const data = new Uint8ClampedArray(w * height * 4)
        for (let y = Math.round(box.ny1 * height); y < Math.round(box.ny2 * height); y++)
          for (let x = Math.round(box.nx1 * w); x < Math.round(box.nx2 * w); x++) data[(y * w + x) * 4 + 3] = 255
        return { data }
      },
    }
  })
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host, id, remove
beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ presets: [] }) }))
  stubImages()
  remove = vi.fn(async (url) => {
    const kind = url === 'data:,old' ? 'old' : 'new'
    return { image: `data:,cut-${kind}`, mask: `data:,mask-${kind}` }
  })
  vi.spyOn(defaultRemoverRegistry, 'getActive').mockReturnValue({ id: 'fake', name: 'Fake', remove })
  const project = createDefaultProject('Two')
  id = project.speakers[0].id
  project.speakers[0] = { ...project.speakers[0], sourceImageUrl: 'data:,old', cutoutUrl: 'data:,cut-old', maskUrl: 'data:,mask-old' }
  listStoredProjects.mockResolvedValue([{ id: project.id }])
  loadProjectFromStorage.mockResolvedValue(project)
  localStorage.setItem('whats-new-seen', '99.12.31.1')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => { root.render(h(App)) })
})
afterEach(() => { heldImages = null; act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const speaker = () => canvas.props.project.speakers.find((s) => s.id === id)
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 50)) })
const move = (t) => act(async () => canvas.props.onUpdateSpeakerTransform(id, t))
async function click(label) {
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === label)
  await act(async () => button.click())
  await settle()
}
async function upload() {
  const input = host.querySelector('input[type="file"][accept="image/jpeg,image/png,image/webp"]')
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['new'], 'new.png', { type: 'image/png' })] })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
  await settle()
  expect(speaker().sourceImageUrl).not.toBe('data:,old')
}
const HAND = { x: 333, y: 444, scaleX: 0.7, scaleY: 0.7 }

describe('a host placed by hand', () => {
  it('stays put when the remover is run again', async () => {
    await move(HAND)
    await click('Re-run remover')
    expect(remove).toHaveBeenCalled()
    expect(speaker().transform).toMatchObject(HAND)
  })

  it('is still auto-framed when nobody moved it', async () => {
    const before = speaker().transform
    await click('Re-run remover')
    expect(speaker().transform).not.toEqual(before)
  })

  it('keeps its place and size on the canvas when its photo is replaced', async () => {
    await move(HAND)
    const wanted = computePersonFrame(OLD, speaker().transform)
    await upload()
    await click('Remove background')
    const got = computePersonFrame(NEW, speaker().transform)
    expect(Math.abs(got.centerX - wanted.centerX)).toBeLessThan(6)
    expect(Math.abs(got.centerY - wanted.centerY)).toBeLessThan(6)
    expect(Math.abs(got.personHeight - wanted.personHeight)).toBeLessThan(6)
    // And it still counts as placed by hand.
    const placed = speaker().transform
    await click('Re-run remover')
    expect(speaker().transform).toEqual(placed)
  })

  it('keeps a move made while the background was being removed', async () => {
    let finish
    remove.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    await click('Re-run remover')
    await move(HAND)
    await act(async () => finish({ image: 'data:,cut-old', mask: 'data:,mask-old' }))
    await settle()
    expect(speaker().transform).toMatchObject(HAND)
  })

  const release = async () => {
    const waiting = heldImages
    heldImages = null
    expect(waiting.length).toBeGreaterThan(0)
    await act(async () => waiting.forEach((loaded) => loaded()))
    await settle()
  }

  it.each([['replaced', true], ['auto-framed', false]])(
    'keeps a move made while the new cutout is being measured (%s)',
    async (_name, replace) => {
      if (replace) {
        await move({ x: 500, y: 300 })
        await upload()
      }
      heldImages = []
      await click(replace ? 'Remove background' : 'Re-run remover')
      await move(HAND)
      await release()
      expect(speaker().transform).toMatchObject(HAND)
    }
  )

  it('ignores a measurement of a photo that has since been replaced', async () => {
    heldImages = []
    await click('Re-run remover')
    await upload()
    const before = speaker().transform
    await release()
    expect(speaker().transform).toEqual(before)
  })

  it('places the newest cutout when the remover runs again before the first is measured', async () => {
    await move(HAND)
    const wanted = computePersonFrame(OLD, speaker().transform)
    await upload()
    heldImages = []
    await click('Remove background')
    const first = heldImages
    heldImages = []
    remove.mockResolvedValue({ image: 'data:,cut-second', mask: 'data:,mask-second' })
    await click('Re-run remover')
    expect(speaker().cutoutUrl).toBe('data:,cut-second')
    const second = heldImages
    heldImages = null
    const before = speaker().transform
    await act(async () => first.forEach((loaded) => loaded()))
    await settle()
    expect(speaker().transform).toEqual(before) // measured from a cutout that is gone
    await act(async () => second.forEach((loaded) => loaded()))
    await settle()
    const got = computePersonFrame(SECOND, speaker().transform)
    expect(Math.abs(got.centerX - wanted.centerX)).toBeLessThan(6)
    expect(Math.abs(got.centerY - wanted.centerY)).toBeLessThan(6)
    expect(Math.abs(got.personHeight - wanted.personHeight)).toBeLessThan(6)
  })
})
