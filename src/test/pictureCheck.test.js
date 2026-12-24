import { describe, expect, it } from 'vitest'
import { checkPicture, contrastRatio, fitInside, readable } from '../modules/thumbnail/pictureCheck'
import { coveredAreas } from '../modules/thumbnail/safeAreas'

const wide = { width: 1280, height: 720 }
const tall = { width: 720, height: 1280 }
const text = (more = {}) => ({
  layerId: 'text', box: { left: 340, top: 60, width: 600, height: 90 }, letterSize: 80, readable: true, ...more,
})
const kinds = (picture) => checkPicture({ canvas: wide, texts: [], images: [], ...picture }).map((f) => `${f.layerId}: ${f.kind}`)

describe('what the check finds', () => {
  it('nothing in a good picture', () => {
    expect(kinds({ texts: [text()], images: [{ layerId: 'spk_1', enlarged: 1.5 }] })).toEqual([])
  })
  it('a text that runs out of the picture, but not the empty air above its letters', () => {
    expect(kinds({ texts: [text({ box: { left: -40, top: 60, width: 1400, height: 90 } })] })).toEqual(['text: outside'])
    expect(kinds({ texts: [text({ box: { left: 340, top: -8, width: 600, height: 90 } })] })).toEqual([])
  })
  it('letters under 6 px high where YouTube shows the picture 168 px wide', () => {
    expect(kinds({ texts: [text({ letterSize: 45 })] })).toEqual(['text: small'])
    expect(kinds({ texts: [text({ letterSize: 46 })] })).toEqual([])
    // A tall picture is narrower, so the same letters are larger in it.
    expect(kinds({ canvas: tall, texts: [text({ box: { left: 60, top: 60, width: 300, height: 40 }, letterSize: 30 })] })).toEqual([])
  })
  it('a text that does not stand out', () => {
    expect(kinds({ texts: [text({ readable: false })] })).toEqual(['text: contrast'])
  })
  it('a text under the length of the video', () => {
    expect(kinds({ texts: [text({ box: { left: 700, top: 600, width: 500, height: 90 } })] })).toEqual(['text: covered'])
    expect(kinds({ texts: [text({ box: { left: 100, top: 600, width: 500, height: 90 } })] })).toEqual([])
  })
  it('a text under the title or the buttons of Shorts, but not one at the top', () => {
    const at = (top, left = 60) => kinds({ canvas: tall, texts: [text({ box: { left, top, width: 300, height: 60 } })] })
    expect(at(1000)).toEqual(['text: covered'])
    expect(at(600, 400)).toEqual(['text: covered'])
    expect(at(60)).toEqual([])
  })
  it('an image enlarged to more than twice its size', () => {
    expect(kinds({ images: [{ layerId: 'background', enlarged: 2.1 }] })).toEqual(['background: soft'])
  })
})

describe('fitting a text inside the picture', () => {
  it('leaves one that fits where it is', () => {
    expect(fitInside({ left: 340, top: 60, width: 600, height: 90 }, wide)).toBe(null)
  })
  it('only moves one that is not too large', () => {
    const fit = fitInside({ left: 900, top: 60, width: 600, height: 90 }, wide)
    expect(fit.scale).toBe(1)
    expect(fit.dx).toBeLessThan(-220)
    expect(fit.dy).toBe(0)
  })
  it('shrinks one that is, and then it fits', () => {
    const box = { left: -100, top: 650, width: 1600, height: 160 }
    const { scale, dx, dy } = fitInside(box, wide)
    expect(scale).toBeLessThan(0.8)
    // Shrinking keeps the middle in place; the move comes after.
    const after = {
      left: box.left + (box.width * (1 - scale)) / 2 + dx, top: box.top + (box.height * (1 - scale)) / 2 + dy,
      width: box.width * scale, height: box.height * scale,
    }
    expect(fitInside(after, wide)).toBe(null)
  })
})

describe('whether a text stands out', () => {
  const white = [255, 255, 255], black = [0, 0, 0], grey = [200, 200, 200]
  const pixels = (...colours) => colours.flatMap((c) => [...c, 255])
  it('measures contrast as WCAG does', () => {
    expect(contrastRatio(white, black)).toBeCloseTo(21)
    expect(contrastRatio([119, 119, 119], white)).toBeCloseTo(4.48, 1)
  })
  it('compares it with what is behind it', () => {
    expect(readable({ inks: [white], behind: pixels(black, black) })).toBe(true)
    expect(readable({ inks: [white], behind: pixels(grey, grey) })).toBe(false)
  })
  it('allows a light spot here and there', () => {
    expect(readable({ inks: [white], behind: pixels(black, black, black, black, grey) })).toBe(true)
  })
  it('counts an outline that stands out from the letters', () => {
    expect(readable({ inks: [white], edge: black, behind: pixels(grey) })).toBe(true)
    expect(readable({ inks: [white], edge: grey, behind: pixels(grey) })).toBe(false)
  })
  it('needs every colour of the text to stand out', () => {
    expect(readable({ inks: [white, [20, 20, 20]], behind: pixels(black) })).toBe(false)
  })
})

it('the covered areas lie inside the picture', () => {
  for (const canvas of [wide, tall]) {
    const areas = coveredAreas(canvas)
    expect(areas.length).toBeGreaterThan(0)
    for (const a of areas) {
      expect(Math.min(a.left, a.top)).toBeGreaterThanOrEqual(0)
      expect(a.left + a.width).toBeLessThanOrEqual(canvas.width)
      expect(a.top + a.height).toBeLessThanOrEqual(canvas.height)
    }
  }
})
