import { describe, it, expect } from 'vitest'
import { applyMaskToImageData, featherMask } from '../services/background-removal/composite'

describe('Mask Compositing (source + alpha mask -> cutout)', () => {
  it('applies grayscale mask to source image data alpha channel', () => {
    // 2x2 image: all red pixels [R, G, B, A]
    const sourceData = new Uint8ClampedArray([
      255, 0, 0, 255,   // pixel (0,0)
      255, 0, 0, 255,   // pixel (1,0)
      255, 0, 0, 255,   // pixel (0,1)
      255, 0, 0, 255,   // pixel (1,1)
    ])

    // 2x2 mask: top-left white (keep), top-right black (remove), bottom-left 128 (semi), bottom-right white
    const maskData = new Uint8ClampedArray([
      255, 255, 255, 255, // 255
      0, 0, 0, 255,       // 0
      128, 128, 128, 255, // 128
      255, 255, 255, 255  // 255
    ])

    const resultData = applyMaskToImageData(sourceData, maskData, 2, 2)

    // Pixel 0,0: red, alpha 255
    expect(resultData[0]).toBe(255)
    expect(resultData[3]).toBe(255)

    // Pixel 1,0: red, alpha 0 (fully removed)
    expect(resultData[4]).toBe(255)
    expect(resultData[7]).toBe(0)

    // Pixel 0,1: red, alpha 128 (semi-transparent)
    expect(resultData[8]).toBe(255)
    expect(resultData[11]).toBe(128)

    // Pixel 1,1: red, alpha 255
    expect(resultData[12]).toBe(255)
    expect(resultData[15]).toBe(255)
  })

  it('supports opacity scaling on mask', () => {
    const sourceData = new Uint8ClampedArray([255, 0, 0, 255])
    const maskData = new Uint8ClampedArray([255, 255, 255, 255])

    const resultData = applyMaskToImageData(sourceData, maskData, 1, 1, { opacity: 0.5 })
    expect(resultData[3]).toBe(128) // 255 * 0.5 rounded
  })

  it('supports feathering / soft thresholding', () => {
    const sourceData = new Uint8ClampedArray([255, 0, 0, 255])
    const maskData = new Uint8ClampedArray([100, 100, 100, 255])

    // With a hard threshold at 128, 100 becomes 0
    const resultWithThreshold = applyMaskToImageData(sourceData, maskData, 1, 1, { threshold: 128 })
    expect(resultWithThreshold[3]).toBe(0)
  })
})

describe('featherMask', () => {
  // The Mac app's window (WebKit) ignores ctx.filter, so the slider did nothing there.
  const width = 60
  const height = 40
  const rgba = (value: (x: number, y: number) => number) => {
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) data.fill(value(x, y), (y * width + x) * 4).fill(255, (y * width + x) * 4 + 3)
    // fill() runs to the end each time; later pixels overwrite it.
    return data
  }
  const at = (data: Uint8ClampedArray, x: number, y: number) => data[(y * width + x) * 4]

  it.each([1, 2, 4, 8])('softens an edge like a Gaussian blur of %i px', (radius) => {
    const mask = rgba((x) => (x < 30 ? 255 : 0))
    featherMask(mask, width, height, radius)
    for (let x = 30 - 2 * radius; x < 30 + 2 * radius; x++) {
      // The share of a Gaussian that lies on the bright side of the edge.
      let share = 0
      for (let k = -200; k < 200; k++) {
        const at = x + 0.5 + (k * radius) / 40
        if (at < 30) share += Math.exp(-((k / 40) ** 2) / 2)
      }
      share /= 40 * Math.sqrt(2 * Math.PI)
      expect(Math.abs(at(mask, x, 20) / 255 - share), `x ${x}`).toBeLessThan(0.02)
    }
  })

  it('does not fade a person out at the edge of the photo', () => {
    const mask = rgba(() => 255)
    featherMask(mask, width, height, 8)
    expect(mask.every((value) => value === 255)).toBe(true)
  })

  it('works on a photo smaller than the blur', () => {
    const mask = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])
    featherMask(mask, 2, 1, 20)
    expect(mask[0]).toBeGreaterThan(100)
    expect(mask[4]).toBeLessThan(155)
  })
})
