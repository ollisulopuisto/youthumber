// What the layers list shows of a layer: all of a photo, and all of what was cut out of one.
import { expect, it } from 'vitest'
import { contentBox } from '../modules/thumbnail/layerPicture'

const W = 100
const H = 60
/** An alpha map with the given filled boxes [x, y, width, height]. */
const alpha = (...boxes) => {
  const map = new Uint8Array(W * H)
  for (const [x, y, w, h] of boxes)
    for (let row = y; row < y + h; row++) map.fill(255, row * W + x, row * W + x + w)
  return map
}

it('is the whole of a photo with nothing cut out, and of an empty one', () => {
  const whole = { x: 0, y: 0, width: W, height: H }
  expect(contentBox(alpha([0, 0, W, H]), W, H)).toEqual(whole)
  expect(contentBox(alpha(), W, H)).toEqual(whole)
})
it('is everything that was cut out, without the empty edges', () => {
  expect(contentBox(alpha([70, 10, 10, 12], [60, 22, 30, 30]), W, H)).toEqual({ x: 60, y: 10, width: 30, height: 42 })
  // Two people in one cutout are both in the layer, so both are shown.
  expect(contentBox(alpha([15, 8, 20, 52], [75, 12, 10, 48]), W, H)).toEqual({ x: 15, y: 8, width: 70, height: 52 })
})
