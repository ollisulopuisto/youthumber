// Which part of a cutout the layers list shows: the head, or the row says nothing.
import { describe, expect, it } from 'vitest'
import { headSquare } from '../modules/thumbnail/layerPicture'

const W = 100
const H = 60
/** An alpha map with the given filled boxes [x, y, width, height]. */
const alpha = (...boxes) => {
  const map = new Uint8Array(W * H)
  for (const [x, y, w, h] of boxes)
    for (let row = y; row < y + h; row++) map.fill(255, row * W + x, row * W + x + w)
  return map
}
const holds = ({ x, y, size }, [bx, by, bw, bh]) => x <= bx && y <= by && x + size >= bx + bw && y + size >= by + bh

describe('the square shown of a cutout', () => {
  it('holds the head and leaves most of the body out', () => {
    const head = [70, 10, 10, 12]
    const square = headSquare(alpha(head, [60, 22, 30, 38]), W, H)
    expect(holds(square, head)).toBe(true)
    expect(square.size).toBeLessThan(30)
  })
  it('follows the person who reaches highest when two are in the photo', () => {
    const tall = [15, 8, 10, 12]
    const square = headSquare(alpha(tall, [8, 20, 26, 40], [75, 12, 10, 12], [66, 24, 28, 36]), W, H)
    expect(holds(square, tall)).toBe(true)
    expect(square.x + square.size).toBeLessThan(66)
  })
  it('is not led away by a stray pixel above the head', () => {
    const head = [70, 10, 10, 12]
    const square = headSquare(alpha([3, 0, 1, 1], head, [60, 22, 30, 38]), W, H)
    expect(holds(square, head)).toBe(true)
  })
  it('stays inside the photo', () => {
    const { x, y, size } = headSquare(alpha([0, 0, 8, 10], [0, 10, 20, 50]), W, H)
    expect(x).toBeGreaterThanOrEqual(0)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(x + size).toBeLessThanOrEqual(W)
  })
  it('is the middle of a photo with nothing cut out, and of an empty one', () => {
    const middle = { x: 20, y: 0, size: 60 }
    expect(headSquare(alpha([0, 0, W, H]), W, H)).toEqual(middle)
    expect(headSquare(alpha(), W, H)).toEqual(middle)
  })
})
