// The check of the finished picture and the areas YouTube covers, on the real canvas.
import { readFile } from 'node:fs/promises'
import { expect, layer, selectionBar, test } from './app.js'

const dialog = (page) => page.getByRole('dialog', { name: 'Check picture' })
const openCheck = async (page) => {
  await page.getByRole('tab', { name: 'Export' }).click()
  await page.getByRole('button', { name: 'Check picture…' }).click()
  await expect(dialog(page)).toBeVisible()
}
const headline = (page) => page.locator('textarea').first()

test('a new picture has nothing to fix, and Esc closes the check', async ({ editor }) => {
  await openCheck(editor)
  await expect(dialog(editor)).toContainText('Nothing to fix')
  await expect(dialog(editor).getByRole('img')).toBeVisible()
  await editor.keyboard.press('Escape')
  await expect(dialog(editor)).toHaveCount(0)
})

test('a headline too long for the picture is found, and one click fits it in', async ({ editor }) => {
  await layer(editor, 'Headline text').click()
  await headline(editor).fill('A headline that goes on and on for much longer than the picture is wide')
  await openCheck(editor)
  await expect(dialog(editor)).toContainText('outside the picture')
  await dialog(editor).getByRole('button', { name: 'Fit inside' }).click()
  await expect(dialog(editor)).not.toContainText('outside the picture')
  // It fits, but only just: the check now says what it cost.
  await expect(dialog(editor)).toContainText('too small')
})

test('letters in the colour of the background are found, and the layer can be shown', async ({ editor }) => {
  await layer(editor, 'Headline text').click()
  await editor.getByLabel('Fill colour', { exact: true }).and(editor.locator('input')).fill('#182030')
  await editor.getByRole('slider', { name: /^Outline/ }).fill('0')
  await openCheck(editor)
  await expect(dialog(editor)).toContainText('does not stand out')
  await dialog(editor).getByRole('button', { name: 'Show layer' }).click()
  await expect(dialog(editor)).toHaveCount(0)
  await expect(selectionBar(editor)).toBeVisible()
})

test('the safe areas show over the picture, stay on, and are not in the file', async ({ editor }) => {
  const areas = editor.locator('[data-safe-area]')
  const file = async () => {
    const [download] = await Promise.all([
      editor.waitForEvent('download'),
      editor.getByRole('button', { name: /^Export 1/ }).click(),
    ])
    return readFile(await download.path())
  }
  await expect(areas).toHaveCount(0)
  const plain = await file()
  await editor.getByRole('tab', { name: 'Export' }).click()
  await editor.getByRole('button', { name: 'Safe areas' }).click()
  await expect(areas).toHaveCount(1)
  expect(Buffer.compare(await file(), plain)).toBe(0)
  await editor.reload()
  await expect(areas).toHaveCount(1)
})
