// The picture itself. Component tests replace the canvas with a stand-in, so these are the only
// tests that select, drag, rotate and export the real one.
import { readFile } from 'node:fs/promises'
import { drag, expect, layer, picture, rotateHandle, selectionBar, serveFonts, test } from './app.js'

const tilt = async (page) => parseInt((await page.locator('label', { hasText: 'Tilt' }).innerText()).replace(/\D*(-?\d+)°.*/s, '$1'))

test('the rotate handle can be grabbed: nothing covers it, and dragging it turns the text', async ({ editor }) => {
  const handle = await rotateHandle(editor)
  const hit = await editor.evaluate(({ x, y }) => document.elementFromPoint(x, y).className, handle)
  expect(hit).toContain('upper-canvas')
  expect(await tilt(editor)).toBe(0)
  await drag(editor, handle, { x: handle.x + 120, y: handle.y + 20 })
  await expect.poll(() => tilt(editor)).toBeGreaterThan(20)
})

test('dragging the text moves it, and Undo puts it back', async ({ editor }) => {
  const before = await selectionBar(editor).boundingBox()
  const text = await textMiddle(editor)
  await drag(editor, text, { x: text.x - 90, y: text.y + 150 })
  await expect.poll(async () => Math.round((await selectionBar(editor).boundingBox()).x - before.x)).toBeCloseTo(-90, -1)
  await editor.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect.poll(async () => Math.round((await selectionBar(editor).boundingBox()).x - before.x)).toBe(0)
})

for (const late of ['font', 'list']) {
  test(`the headline is measured again when its font arrives late (the ${late})`, async ({ editor }) => {
    // Tilted, a text is higher the wider its letters are, and the bar lies below it.
    const handle = await rotateHandle(editor)
    await drag(editor, handle, { x: handle.x + 120, y: handle.y + 60 })
    await expect(selectionBar(editor)).toBeVisible()
    const place = async () => {
      const { x, y } = await selectionBar(editor).boundingBox()
      return [Math.round(x), Math.round(y)]
    }
    const right = await place()
    await editor.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(editor.getByRole('status').filter({ hasText: /saved/i })).toBeAttached()

    // Until its font is there, a letter is half as wide as it should be.
    await editor.addInitScript(() => {
      const measure = CanvasRenderingContext2D.prototype.measureText
      CanvasRenderingContext2D.prototype.measureText = function (text) {
        const real = measure.call(this, text)
        const here = [...document.fonts].some((face) => face.family.includes('Montserrat') && face.status === 'loaded')
        return here ? real : new Proxy(real, { get: (o, key) => o[key] * 0.5 })
      }
    })
    let arrive
    await editor.unrouteAll()
    await serveFonts(editor, late, new Promise((resolve) => { arrive = resolve }))
    // Not until everything has loaded: what we hold back holds that up too.
    await editor.reload({ waitUntil: 'domcontentloaded' })
    await layer(editor, 'Headline text').click()
    await expect(selectionBar(editor)).toBeVisible()
    expect(await place()).not.toEqual(right)
    arrive()
    await expect.poll(place).toEqual(right)
  })
}

const words = (page) => page.getByRole('textbox', { name: /^(Text|Headline) content$/ })

test('text can be written straight in the picture, for as long as it takes', async ({ editor }) => {
  const box = await picture(editor).boundingBox()
  const middle = await textMiddle(editor)
  await editor.mouse.dblclick(middle.x, middle.y)
  await editor.keyboard.press('ControlOrMeta+a')
  await editor.keyboard.type('Written here', { delay: 20 })
  await expect(words(editor)).toHaveValue('Written here')
  // Emptied and begun again.
  await editor.keyboard.press('ControlOrMeta+a')
  await editor.keyboard.press('Backspace')
  await editor.keyboard.type('Again', { delay: 20 })
  await expect(words(editor)).toHaveValue('Again')
  await editor.mouse.click(box.x + 8, box.y + box.height - 8)
  // Leaving the text adds no step of its own: one Undo takes the last letter.
  await editor.keyboard.press('ControlOrMeta+z')
  await layer(editor, 'Headline text').click()
  await expect(words(editor)).toHaveValue('Agai')
})

test('a new text is ready to be written over', async ({ editor }) => {
  await editor.getByRole('button', { name: /Text$/ }).first().click()
  await expect(selectionBar(editor)).toBeVisible()
  await editor.keyboard.type('Part 2', { delay: 20 })
  await expect(words(editor)).toHaveValue('Part 2')
  // The field beside the picture takes over when it is used.
  await words(editor).fill('Part 3')
  await expect(words(editor)).toBeFocused()
  await expect(layer(editor, 'Part 3')).toHaveCount(1)
})

const addText = (page) => page.getByRole('button', { name: /Text$/ }).first().click()
const barPlace = async (page) => { const { x, y } = await selectionBar(page).boundingBox(); return { x: Math.round(x), y: Math.round(y) } }

test('a new text can be moved, nudged and deleted before anything is written', async ({ editor }) => {
  await addText(editor)
  await expect(layer(editor, 'New text')).toHaveAttribute('aria-selected', 'true')
  const box = await picture(editor).boundingBox()
  const at = { x: box.x + box.width / 2, y: box.y + box.height * 0.82 }
  const first = await barPlace(editor)
  await drag(editor, at, { x: at.x - 60, y: at.y - 120 })
  await expect.poll(async () => first.y - (await barPlace(editor)).y).toBeGreaterThan(80)
  const second = await barPlace(editor)
  await editor.keyboard.press('Shift+ArrowUp')
  await expect.poll(async () => (await barPlace(editor)).y).toBeLessThan(second.y)
  await editor.keyboard.press('Delete')
  await expect(layer(editor, 'New text')).toHaveCount(0)
})

test('using a control beside the picture ends the writing, and the text can be moved again', async ({ editor }) => {
  await addText(editor)
  await editor.keyboard.type('Part 2', { delay: 20 })
  await editor.getByRole('button', { name: 'Bold', exact: true }).click()
  await expect(layer(editor, 'Part 2')).toHaveAttribute('aria-selected', 'true')
  const before = await barPlace(editor)
  const box = await picture(editor).boundingBox()
  const at = { x: box.x + box.width / 2, y: box.y + box.height * 0.82 }
  await drag(editor, at, { x: at.x, y: at.y - 120 })
  await expect.poll(async () => before.y - (await barPlace(editor)).y).toBeGreaterThan(80)
  await expect(words(editor)).toHaveValue('Part 2')
})

test('the selection bar goes away while the object is dragged', async ({ editor }) => {
  const text = await textMiddle(editor)
  await editor.mouse.move(text.x, text.y)
  await editor.mouse.down()
  await editor.mouse.move(text.x + 40, text.y + 40, { steps: 4 })
  await expect(selectionBar(editor)).toHaveCount(0)
  await editor.mouse.up()
  await expect(selectionBar(editor)).toBeVisible()
})

test('a right click on the text opens its menu there', async ({ editor }) => {
  const text = await textMiddle(editor)
  await editor.mouse.click(text.x, text.y, { button: 'right' })
  const menu = editor.getByRole('menu')
  await expect(menu).toBeVisible()
  const box = await menu.boundingBox()
  expect(Math.abs(box.x - text.x)).toBeLessThan(10)
})

test('the menu takes the focus, and Esc or a click elsewhere closes it', async ({ editor }) => {
  const menu = editor.getByRole('menu')
  const { x, y } = await textMiddle(editor)
  const open = async () => {
    await editor.mouse.click(x, y, { button: 'right' })
    await expect(menu.getByRole('menuitem').and(editor.locator(':focus'))).toHaveCount(1)
  }
  await open()
  await editor.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await open()
  await editor.mouse.click(5, 5)
  await expect(menu).toHaveCount(0)
})

test('a click on the bare picture clears the selection', async ({ editor }) => {
  const box = await picture(editor).boundingBox()
  await editor.mouse.click(box.x + 8, box.y + box.height - 8)
  await expect(selectionBar(editor)).toHaveCount(0)
  await expect(layer(editor, 'Headline text')).toHaveAttribute('aria-selected', 'false')
})

for (const { portrait, width, height } of [
  { portrait: false, width: 1920, height: 1080 },
  { portrait: true, width: 1080, height: 1920 },
]) {
  test(`exports ${width}×${height} without the selection's marks`, async ({ editor }) => {
    if (portrait) await editor.getByRole('button', { name: '9:16' }).click()
    const name = `Export ${width}×${height}`
    await editor.getByRole('tab', { name: 'Export' }).click()
    await editor.getByLabel('Export format').selectOption('png')
    const shown = await countLight(editor, await canvasUrl(editor))
    const [download] = await Promise.all([editor.waitForEvent('download'), editor.getByRole('button', { name }).click()])
    expect(download.suggestedFilename()).toMatch(new RegExp(`${width}x${height}.*\\.png$`))
    const url = `data:image/png;base64,${(await readFile(await download.path())).toString('base64')}`
    const file = await countLight(editor, url)
    expect([file.width, file.height]).toEqual([width, height])
    // The headline is in the file, and the row of the rotate handle, above it, is empty.
    expect(file.light).toBeGreaterThan(0)
    expect(file.top).toBeGreaterThan(shown.top + 0.02)
  })
}

const canvasUrl = (page) => page.locator('canvas.lower-canvas').evaluate((canvas) => canvas.toDataURL())

/** How much of a picture is near white, and how far down (0–1) it begins. */
const countLight = (page, url) =>
  page.evaluate(async (src) => {
    const image = new Image()
    image.src = src
    await image.decode()
    const { width, height } = image
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, width, height)
    let light = 0
    let first = -1
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) continue
      light++
      if (first < 0) first = Math.floor(i / 4 / width)
    }
    return { width, height, light, top: first / height }
  }, url)

/** The middle of the headline: straight below its rotate handle. */
async function textMiddle(page) {
  const handle = await rotateHandle(page)
  return { x: handle.x, y: handle.y + 62 }
}

test('without a connection the editor works in the system’s font, with no error', async ({ editor }) => {
  for (const down of ['https://fonts.gstatic.com/**', 'https://fonts.googleapis.com/**']) {
    await editor.route(down, (route) => route.abort())
    await editor.reload()
    await layer(editor, 'Headline text').click()
    await expect(selectionBar(editor)).toBeVisible()
  }
})
