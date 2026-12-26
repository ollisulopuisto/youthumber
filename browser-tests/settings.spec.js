import { expect, test } from './app.js'

test('nothing of the editor shows on top of the settings', async ({ editor }) => {
  const bar = editor.getByRole('button', { name: 'Edit text' }).first()
  await expect(bar).toBeVisible()
  const { x, y, width, height } = await bar.boundingBox()
  await editor.keyboard.press('Control+,')
  const settings = editor.locator('section[aria-label="Settings"]')
  await expect(settings).toBeVisible()
  const onTop = await settings.evaluate((view, [px, py]) => {
    // The covered editor is inert, and elementFromPoint skips what is inert.
    document.querySelectorAll('[inert]').forEach((part) => part.removeAttribute('inert'))
    return view.contains(document.elementFromPoint(px, py))
  }, [x + width / 2, y + height / 2])
  expect(onTop).toBe(true)
})
