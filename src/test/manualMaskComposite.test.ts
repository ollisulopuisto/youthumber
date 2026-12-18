import { expect, it, vi } from 'vitest'
import { compositeSourceWithMask } from '../services/background-removal/composite'

it('composites the manual layer without copying a second mask back into the canvas readback', async () => {
  const source = new Uint8ClampedArray([100, 80, 60, 255, 11, 22, 33, 255])
  const mask = new Uint8ClampedArray([200, 200, 200, 255, 100, 100, 100, 255])
  const edit = new Uint8ClampedArray([0, 0, 0, 128, 0, 0, 0, 0])
  const copyBack = vi.spyOn(mask, 'set')
  const putImageData = vi.fn()
  const layers = [source, mask, edit]
  const createElement = vi.spyOn(document, 'createElement').mockImplementation(() => ({
    width: 2,
    height: 1,
    getContext: () => ({ drawImage: () => {}, getImageData: () => ({ data: layers.shift() }), putImageData }),
    toDataURL: () => 'data:image/png;base64,fixture',
  }) as unknown as HTMLCanvasElement)
  vi.stubGlobal('ImageData', class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  })
  try {
    const layer = { width: 2, height: 1 } as HTMLCanvasElement
    await compositeSourceWithMask(layer, layer, { manualMask: layer })
    expect(putImageData.mock.calls[0][0].data).toEqual(
      new Uint8ClampedArray([100, 80, 60, 100, 11, 22, 33, 100]),
    )
    expect(copyBack).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    createElement.mockRestore()
    copyBack.mockRestore()
  }
})
