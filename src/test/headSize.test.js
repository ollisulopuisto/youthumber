import { describe, it, expect } from 'vitest'
import {
  apparentHeadHeight,
  faceToPixels,
  headCenterOnCanvas,
  matchHeadSizes,
  measurementsStillValid,
  pickFace,
} from '../modules/thumbnail/headSize'

const IMAGE = { width: 1000, height: 800 }
const t = (over = {}) => ({ x: 360, y: 400, scaleX: 1, scaleY: 1, rotation: 0, ...over })
const entry = (id, transform, face) => ({ id, transform, imageSize: IMAGE, face })

describe('apparentHeadHeight', () => {
  it('is the face height in source pixels times the layer scale', () => {
    expect(apparentHeadHeight({ cx: 500, cy: 300, height: 100 }, t({ scaleY: 0.5 }))).toBe(50)
  })
})

describe('headCenterOnCanvas', () => {
  const face = { cx: 600, cy: 300, height: 100 } // 100 right of, 100 above the image centre
  it('offsets from the image centre by the scaled face position', () => {
    expect(headCenterOnCanvas(t({ scaleX: 2, scaleY: 2 }), IMAGE, face)).toEqual({ x: 560, y: 200 })
  })
  it('mirrors the offset when the layer is flipped', () => {
    expect(headCenterOnCanvas(t({ flipX: true }), IMAGE, face).x).toBeCloseTo(260)
  })
  it('rotates the offset clockwise around the image centre', () => {
    const p = headCenterOnCanvas(t({ rotation: 90 }), IMAGE, face)
    expect(p.x).toBeCloseTo(360 + 100) // (100,-100) rotated 90deg cw -> (100,100)
    expect(p.y).toBeCloseTo(400 + 100)
  })
})

describe('matchHeadSizes', () => {
  const small = entry('a', t({ scaleX: 0.5, scaleY: 0.5 }), { cx: 500, cy: 400, height: 100 }) // 50
  const big = entry('b', t({ x: 900, scaleX: 1, scaleY: 1 }), { cx: 500, cy: 400, height: 100 }) // 100

  it('makes every head the average apparent height by default', () => {
    const { targetHeight, transforms } = matchHeadSizes([small, big])
    expect(targetHeight).toBe(75)
    expect(transforms.a.scaleY).toBeCloseTo(0.75)
    expect(transforms.b.scaleY).toBeCloseTo(0.75)
  })

  it('can match everyone to a chosen speaker', () => {
    const { transforms } = matchHeadSizes([small, big], { referenceId: 'b' })
    expect(transforms.a.scaleX).toBeCloseTo(1)
    expect(transforms.b.scaleX).toBeCloseTo(1)
  })

  it('keeps each head where it was on the canvas', () => {
    const off = entry('c', t({ x: 300, y: 350, scaleX: 0.5, scaleY: 0.5, rotation: 20 }), {
      cx: 700,
      cy: 250,
      height: 100,
    })
    const before = headCenterOnCanvas(off.transform, IMAGE, off.face)
    const { transforms } = matchHeadSizes([off, big])
    const after = headCenterOnCanvas({ ...off.transform, ...transforms.c }, IMAGE, off.face)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })

  it('leaves speakers without a face out of the result and the average', () => {
    const { targetHeight, transforms } = matchHeadSizes([small, big, entry('x', t(), null)])
    expect(targetHeight).toBe(75)
    expect(transforms.x).toBeUndefined()
  })

  it('does nothing with fewer than two measurable heads', () => {
    expect(matchHeadSizes([small]).transforms).toEqual({})
  })
})

describe('pickFace', () => {
  // 4x4 alpha grid; the person occupies the left half.
  const grid = {
    cols: 4,
    rows: 4,
    data: Uint8Array.from([255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0]),
  }
  const left = { x: 0.05, y: 0.1, width: 0.3, height: 0.3 }
  const right = { x: 0.6, y: 0.1, width: 0.3, height: 0.3 }

  it('takes the face that sits on the cutout', () => {
    expect(pickFace([right, left], grid)).toBe(left)
  })
  it('returns null when no face touches the cutout', () => {
    expect(pickFace([right], grid)).toBeNull()
  })
  it('returns null for no faces', () => {
    expect(pickFace([], grid)).toBeNull()
  })
})

describe('faceToPixels', () => {
  it('turns a normalised box into a centre and height in source pixels', () => {
    expect(faceToPixels({ x: 0.1, y: 0.2, width: 0.2, height: 0.3 }, { width: 1000, height: 800 })).toEqual({
      cx: 200,
      cy: 280,
      height: 240,
    })
  })
})

describe('measurementsStillValid', () => {
  const speaker = (id, over = {}) => ({
    id,
    sourceImageUrl: 'photo-' + id,
    cutoutUrl: 'cut-' + id,
    transform: t(),
    ...over,
  })
  const project = (...speakers) => ({ speakers })

  it('holds when nothing about the measured speakers changed', () => {
    const before = project(speaker('a'), speaker('b'))
    const now = project(speaker('a'), speaker('b'))
    expect(measurementsStillValid(before, now, ['a', 'b'])).toBe(true)
  })

  it('fails when a speaker was moved or resized meanwhile', () => {
    const before = project(speaker('a'), speaker('b'))
    const now = project(speaker('a', { transform: t({ x: 10 }) }), speaker('b'))
    expect(measurementsStillValid(before, now, ['a', 'b'])).toBe(false)
  })

  it('fails when a photo or cutout was replaced under the same id', () => {
    const before = project(speaker('a'), speaker('b'))
    expect(
      measurementsStillValid(before, project(speaker('a', { sourceImageUrl: 'new' }), speaker('b')), ['a', 'b'])
    ).toBe(false)
    expect(
      measurementsStillValid(before, project(speaker('a'), speaker('b', { cutoutUrl: 'new' })), ['a', 'b'])
    ).toBe(false)
  })

  it('fails when a measured speaker disappeared', () => {
    expect(measurementsStillValid(project(speaker('a'), speaker('b')), project(speaker('a')), ['a', 'b'])).toBe(false)
  })
})
