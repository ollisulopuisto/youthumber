// Which face in a photo is the speaker's, and how big: what "Match head sizes" measures.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { measureSpeakerFace } from '../modules/thumbnail/speakerFace'
import { detectFaces } from '../services/faces'

vi.mock('../services/faces', () => ({ detectFaces: vi.fn() }))

const LEFT = { x: 0.1, y: 0.2, width: 0.2, height: 0.4 }
const RIGHT = { x: 0.7, y: 0.2, width: 0.1, height: 0.2 }
// The photo is 400 × 200. The cutout is opaque on one side only.
let opaque
beforeEach(() => {
  vi.stubGlobal('Image', class {
    naturalWidth = 400
    naturalHeight = 200
    set src(_url) { queueMicrotask(() => this.onload()) }
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    drawImage() {},
    getImageData: (_x, _y, cols, rows) => {
      const data = new Uint8ClampedArray(cols * rows * 4)
      for (let i = 0; i < cols * rows; i++) data[i * 4 + 3] = opaque(i % cols / cols) ? 255 : 0
      return { data }
    },
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const photo = 'data:image/png;base64,AAAA'

it('takes the largest face of a photo without a cutout, in pixels of the photo', async () => {
  detectFaces.mockResolvedValue([LEFT, RIGHT])
  const { face, imageSize } = await measureSpeakerFace({ sourceImageUrl: photo })
  expect(imageSize).toEqual({ width: 400, height: 200 })
  expect(face.cx).toBeCloseTo(80)
  expect(face.cy).toBeCloseTo(80)
  expect(face.height).toBeCloseTo(80)
  expect(detectFaces).toHaveBeenLastCalledWith(photo)
})

it('takes the face that is on the cutout, even when another is larger', async () => {
  detectFaces.mockResolvedValue([LEFT, RIGHT])
  opaque = (x) => x > 0.6
  const { face } = await measureSpeakerFace({ sourceImageUrl: photo, cutoutUrl: 'data:cut' })
  expect(face.cx).toBeCloseTo(300)
  opaque = (x) => x < 0.4
  expect((await measureSpeakerFace({ sourceImageUrl: photo, cutoutUrl: 'data:cut' })).face.cx).toBeCloseTo(80)
})

it('is null when no face is found', async () => {
  detectFaces.mockResolvedValue([])
  expect(await measureSpeakerFace({ sourceImageUrl: photo })).toBeNull()
})

it('sends the engine the picture itself, not an address only this page can open', async () => {
  detectFaces.mockResolvedValue([LEFT])
  vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['abc'], { type: 'image/png' }) })))
  await measureSpeakerFace({ sourceImageUrl: 'blob:http://localhost/1' })
  expect(detectFaces).toHaveBeenLastCalledWith('data:image/png;base64,YWJj')
})
