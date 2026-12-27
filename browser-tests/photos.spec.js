// Pictures on their way into a project. The largest export is 1920 pixels, so what is much
// larger only makes every later step slower.
import { expect, layer, test } from './app.js'

/** A picture made in the page: the left half red, the right half blue or `right`. */
const picture = (page, width, height, type, right = '#00f') =>
  page.evaluate(([w, h, mime, color]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f00'
    ctx.fillRect(0, 0, w / 2, h)
    if (color) {
      ctx.fillStyle = color
      ctx.fillRect(w / 2, 0, w / 2, h)
    }
    return canvas.toDataURL(mime).split(',')[1]
  }, [width, height, type, right]).then((data) => Buffer.from(data, 'base64'))

/** The JPEG with a tag that says "turn me a quarter to the right", as phones save portraits. */
function tagged(jpeg) {
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from(tiff)])
  const head = Buffer.from([0xff, 0xe1, 0, body.length + 2])
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)])
}

const upload = (page, input, buffer, mimeType) =>
  page.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').nth(input).setInputFiles({ name: 'photo', mimeType, buffer })

/** Size, type and two pixels (near the top left and the bottom right) of a picture on the page. */
const look = (image) =>
  image.evaluate(async (img) => {
    await img.decode()
    const { naturalWidth: width, naturalHeight: height } = img
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const at = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].map((value) => Math.round(value / 255))
    return { width, height, type: img.src.slice(5, img.src.indexOf(';')), first: at(9, 9), last: at(width - 9, height - 9) }
  })

const RED = [1, 0, 0, 1]
const BLUE = [0, 0, 1, 1]

test('a photo from a phone comes in at 2560 pixels, the right way up', async ({ editor }) => {
  await upload(editor, 0, tagged(await picture(editor, 4032, 3024, 'image/jpeg')), 'image/jpeg')
  // Turned to the right, the red half is on top.
  expect(await look(editor.getByAltText('Original'))).toEqual({ width: 1920, height: 2560, type: 'image/jpeg', first: RED, last: BLUE })
})

test('a large picture keeps what is see-through in it, and is a JPEG when nothing is', async ({ editor }) => {
  await upload(editor, 0, await picture(editor, 3000, 1500, 'image/png', null), 'image/png')
  expect(await look(editor.getByAltText('Original'))).toEqual({ width: 2560, height: 1280, type: 'image/png', first: RED, last: [0, 0, 0, 0] })
  await upload(editor, 0, await picture(editor, 3000, 1500, 'image/png'), 'image/png')
  await expect.poll(async () => (await look(editor.getByAltText('Original'))).type).toBe('image/jpeg')
})

test('a photo that is small enough is kept as it is', async ({ editor }) => {
  const photo = await picture(editor, 2560, 1440, 'image/jpeg')
  await upload(editor, 0, photo, 'image/jpeg')
  expect(await editor.getByAltText('Original').getAttribute('src')).toBe(`data:image/jpeg;base64,${photo.toString('base64')}`)
})

test('a background photo is made smaller too', async ({ editor }) => {
  const inputs = await editor.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').count()
  await upload(editor, inputs - 1, await picture(editor, 4000, 2000, 'image/jpeg'), 'image/jpeg')
  expect(await look(editor.getByAltText('Background', { exact: true }))).toMatchObject({ width: 2560, height: 1280 })
})

test('a layer with a photo shows it in the layers list, without making the row taller', async ({ editor }) => {
  const row = layer(editor, 'Left · Person 1')
  const before = await row.boundingBox()
  // A person cut out: a red head on the left, a blue body under it, nothing around them.
  const person = await editor.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 })
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f00'
    ctx.fillRect(300, 200, 160, 200)
    ctx.fillStyle = '#00f'
    ctx.fillRect(180, 400, 400, 500)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await upload(editor, 0, Buffer.from(person, 'base64'), 'image/png')
  const small = row.locator('[data-layer-picture="picture"] img')
  await expect(small).toBeVisible()
  const { width, middle } = await small.evaluate(async (img) => {
    await img.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 80, height: 80 })
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    return { width: img.naturalWidth, middle: [...ctx.getImageData(40, 30, 1, 1).data] }
  })
  expect(width).toBe(80)
  expect(middle).toEqual([255, 0, 0, 255])
  expect((await row.boundingBox()).height).toBe(before.height)
})
