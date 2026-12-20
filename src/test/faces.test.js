import { describe, it, expect, vi, afterEach } from 'vitest'
import { detectFaces } from '../services/faces'

afterEach(() => vi.unstubAllGlobals())

describe('detectFaces', () => {
  it('posts the image to the engine and returns the boxes', async () => {
    const faces = [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }]
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ faces }) })
    vi.stubGlobal('fetch', fetchMock)
    await expect(detectFaces('data:image/png;base64,AAAA')).resolves.toEqual(faces)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/detect-faces$/)
    expect(JSON.parse(init.body)).toEqual({ image: 'data:image/png;base64,AAAA' })
  })

  it('explains when the engine cannot detect faces', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 501,
        text: async () => JSON.stringify({ detail: 'Face detection requires macOS Vision' }),
      })
    )
    await expect(detectFaces('x')).rejects.toThrow(/requires macOS Vision/)
  })
})
