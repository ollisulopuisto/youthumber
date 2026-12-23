import { describe, it, expect, vi } from 'vitest'
import { ImglyBackgroundRemover } from '../services/background-removal/ImglyBackgroundRemover'

// Mock the heavy @imgly/background-removal module for fast isolated unit tests
vi.mock('@imgly/background-removal', () => ({
  removeBackground: vi.fn().mockImplementation(async (_image, options) => {
    options?.progress?.('fetch:model', 0, 0)
    options?.progress?.('compute:inference', 1, 2)
    options?.progress?.('compute:inference', 1, 1)
    return new Blob(['fake-cutout-png'], { type: 'image/png' })
  }),
  segmentForeground: vi.fn().mockImplementation(async () => {
    return new Blob(['fake-mask-png'], { type: 'image/png' })
  }),
}))

describe('ImglyBackgroundRemover Adapter', () => {
  it('identifies with id imgly-wasm', () => {
    const remover = new ImglyBackgroundRemover()
    expect(remover.id).toBe('imgly-wasm')
    expect(remover.name).toBe('Built-in engine')
  })

  it('removes background and produces both cutout and mask blobs', async () => {
    const remover = new ImglyBackgroundRemover()
    const onProgress = vi.fn()
    const sampleInput = new Blob(['test-image'], { type: 'image/jpeg' })

    const result = await remover.remove(sampleInput, { onProgress })

    expect(await (result.image as Blob).text()).toBe('fake-cutout-png')
    expect(await (result.mask as Blob).text()).toBe('fake-mask-png')
    expect(result.metadata?.backendId).toBe('imgly-wasm')
    // Half done is 50 %, and only the end is 100 %.
    expect(onProgress.mock.calls.map(([percent]) => percent)).toEqual([10, 50, 95, 100])
  })

  it('does not start once it is cancelled', async () => {
    const signal = AbortSignal.abort()
    await expect(new ImglyBackgroundRemover().remove(new Blob(['x']), { signal })).rejects.toThrow(/aborted/)
  })
})
