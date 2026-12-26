// A speaker's mask: the brush and the edge slider, on a photo cut out by a stand-in for the
// Mac app's engine.
import { expect, test } from './app.js'

const WIDTH = 1200
const HEIGHT = 800

/** Uploads a grey photo whose left half is the person, and removes its background. */
async function cutOut(page) {
  const [photo, mask, cutout] = await page.evaluate(([w, h]) => {
    const picture = (paint) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
      paint(canvas.getContext('2d'))
      return canvas.toDataURL()
    }
    const fill = (color, width) => (ctx) => { ctx.fillStyle = color; ctx.fillRect(0, 0, width, h) }
    return [
      picture(fill('#888', w)),
      picture((ctx) => { fill('#000', w)(ctx); fill('#fff', w / 2)(ctx) }),
      picture(fill('#888', w / 2)),
    ]
  }, [WIDTH, HEIGHT])
  await page.route('**/remove', (route) => route.fulfill({ json: { image: cutout, mask, objectsMask: null, metadata: {} } }))
  await page.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').first().setInputFiles({
    name: 'person.png',
    mimeType: 'image/png',
    buffer: Buffer.from(photo.split(',')[1], 'base64'),
  })
  await page.getByRole('button', { name: /^Remove background/ }).first().click()
  await expect(page.getByAltText('Cutout')).toBeVisible()
}

/** How opaque the cutout is, a few pixels to each side of the person's edge: 0 to 255. */
const edge = (page) =>
  page.getByAltText('Cutout').evaluate(async (img) => {
    await img.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: 1 })
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, -300)
    const { data } = ctx.getImageData(canvas.width / 2 - 4, 0, 8, 1)
    return [data[3], data[7 * 4 + 3]]
  })

test('Feather softens the edge, also where the canvas has no filters, as in the Mac app', async ({ editor }) => {
  await editor.evaluate(() => delete CanvasRenderingContext2D.prototype.filter)
  await cutOut(editor)
  expect(await edge(editor)).toEqual([255, 0])
  await editor.locator('[data-speaker-id]').first().click({ position: { x: 5, y: 5 } })
  await editor.locator('input[type="range"][max="20"]').fill('10')
  await expect.poll(async () => {
    const [inside, outside] = await edge(editor)
    return inside < 220 && inside > 128 && outside > 35 && outside < 128
  }).toBe(true)
})

test('the mask brush redraws only what it painted, and the picture is right', async ({ editor }) => {
  await cutOut(editor)
  await editor.getByRole('button', { name: /^Edit mask/ }).first().click()
  const dialog = editor.getByRole('dialog')
  const canvas = dialog.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect.poll(() => canvas.evaluate((el) => el.getContext('2d').getImageData(5, 5, 1, 1).data[3])).toBe(255)
  await canvas.evaluate((el) => {
    window.drawn = []
    const put = CanvasRenderingContext2D.prototype.putImageData
    CanvasRenderingContext2D.prototype.putImageData = function (data, ...rest) {
      if (this.canvas === el) window.drawn.push((data.width * data.height) / (el.width * el.height))
      return put.call(this, data, ...rest)
    }
  })
  const keep = (name) =>
    canvas.evaluate((el, key) => { window[key] = el.getContext('2d').getImageData(0, 0, el.width, el.height).data }, name)
  /** The largest difference between two kept pictures, in any colour of any pixel. */
  const apart = (a, b) =>
    editor.evaluate((keys) => {
      const [one, other] = keys.map((key) => window[key])
      return one.reduce((most, value, i) => Math.max(most, Math.abs(value - other[i])), 0)
    }, [a, b])
  await keep('before')
  const box = await canvas.boundingBox()
  await editor.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3)
  await editor.mouse.down()
  await editor.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.8, { steps: 12 })
  await editor.mouse.up()
  await keep('painted')
  expect(Math.max(...(await editor.evaluate(() => window.drawn)))).toBeLessThan(0.1)

  // Undo and Redo draw all of it again: the same picture.
  await dialog.getByRole('button', { name: /^Undo/ }).click()
  await keep('undone')
  expect(await apart('undone', 'before')).toBe(0)
  await dialog.getByRole('button', { name: /^Redo/ }).click()
  await keep('redone')
  expect(await apart('redone', 'before')).toBeGreaterThan(50)
  expect(await apart('redone', 'painted')).toBeLessThanOrEqual(2)
})
