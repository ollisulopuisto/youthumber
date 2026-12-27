// Selkeä, Motion and Messages: what Undo, Redo and a deletion show, in a real browser.
import { expect, layer, test } from './app.js'

const toast = (page) => page.locator('[data-toast]')
const flashes = (page) => page.locator('[data-flash], [data-flashes] > div')
const names = (page) => page.getByRole('option').evaluateAll((rows) => rows.map((row) => row.dataset.layer))

/** Holds every animation at its start, so what it shows can be looked at. */
const hold = (page) =>
  page.evaluate(() => {
    const stop = (animation) => {
      if (!(animation instanceof CSSAnimation)) return
      animation.pause()
      animation.currentTime = 0
    }
    document.addEventListener('animationstart', () => document.getAnimations().forEach(stop), true)
  })

test('a deleted layer says so, and Undo in the message brings it back', async ({ editor }) => {
  const atFirst = await names(editor)
  await editor.getByRole('button', { name: /Text$/ }).first().click()
  await expect(editor.getByRole('option')).toHaveCount(atFirst.length + 1)
  const before = await names(editor)
  await editor.keyboard.press('Escape')
  const row = editor.locator(`[data-layer="${before.find((id) => !atFirst.includes(id))}"]`)
  await row.click()
  await row.getByRole('button', { name: /^Delete/ }).click()
  await expect(toast(editor)).toContainText('Deleted “')
  await toast(editor).getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => names(editor)).toEqual(before)
  await expect(toast(editor)).toHaveCount(1)
  await expect(toast(editor)).toContainText('Undid: deleting ')
  await toast(editor).getByRole('button', { name: 'Redo' }).click()
  await expect(toast(editor)).toContainText('Redid: deleting ')
  await expect(row).toHaveCount(0)
})

test('Undo flashes what changed, on its row and in the picture, and leaves nothing behind', async ({ editor }) => {
  await layer(editor, 'Headline text').click()
  await editor.keyboard.press('ArrowRight')
  await hold(editor)
  await editor.keyboard.press('ControlOrMeta+z')
  await expect(toast(editor)).toContainText('Undid: change to Headline text')
  await expect(editor.locator('[data-layer="text"] [data-flash]')).toHaveCSS('opacity', '1')
  await expect(flashes(editor)).toHaveCount(2)
  const box = await editor.locator('[data-flashes] > div').boundingBox()
  const canvas = await editor.locator('canvas.lower-canvas').boundingBox()
  expect(box.width).toBeGreaterThan(50)
  expect(box.width).toBeLessThan(canvas.width)
  await editor.evaluate(() => document.getAnimations().forEach((a) => a.finish()))
  await expect(editor.locator('[data-flashes] > div')).toHaveCount(0)
  await expect(editor.locator('[data-flash]')).toHaveCSS('opacity', '0')
})

test('the offer to undo goes when something else is changed', async ({ editor }) => {
  await layer(editor, 'Headline text').click()
  await editor.keyboard.press('ArrowRight')
  await editor.keyboard.press('ControlOrMeta+z')
  await expect(toast(editor)).toHaveCount(1)
  await editor.keyboard.press('ArrowDown')
  await expect(toast(editor)).toHaveCount(0)
})

test('a row that is moved slides from its old place', async ({ editor }) => {
  await hold(editor)
  const row = layer(editor, 'Headline text')
  await row.click()
  const old = await row.boundingBox()
  await row.getByRole('button', { name: /down/i }).click()
  await expect(row).toHaveAttribute('data-moved', '')
  expect(Math.abs((await row.boundingBox()).y - old.y)).toBeLessThan(1)
  await editor.evaluate(() => document.getAnimations().forEach((a) => a.finish()))
  expect((await row.boundingBox()).y).toBeGreaterThan(old.y + 10)
})

test('buttons and rows change their look in the time Selkeä gives', async ({ editor }) => {
  await expect(layer(editor, 'Background')).toHaveCSS('transition-duration', '0.09s')
})

test('with less motion the flash stands still and is then gone', async ({ editor }) => {
  await editor.emulateMedia({ reducedMotion: 'reduce' })
  await layer(editor, 'Headline text').click()
  await editor.keyboard.press('ArrowRight')
  await editor.keyboard.press('ControlOrMeta+z')
  const flash = editor.locator('[data-layer="text"] [data-flash]')
  await expect(flash).toHaveCSS('animation-duration', '1.2s')
  await expect(flash).toHaveCSS('opacity', '1')
  await expect(flash).toHaveCSS('opacity', '0')
})
