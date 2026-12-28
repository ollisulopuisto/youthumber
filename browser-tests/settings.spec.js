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

test('the rows of a pane follow the grid of Selkeä', async ({ editor }) => {
  await editor.evaluate(() => { window.pywebview = { api: { test_versions: async () => false } } })
  await editor.keyboard.press('Control+,')
  const settings = editor.locator('section[aria-label="Settings"]')
  const testing = settings.getByRole('checkbox', { name: 'Offer test versions too' })
  await expect(testing).toBeVisible()
  const language = settings.getByRole('combobox', { name: 'Language' })
  const name = settings.getByText('Language', { exact: true })
  const [nameBox, field, check] = await Promise.all([name, language, testing].map((part) => part.boundingBox()))
  expect(nameBox.width).toBe(200)
  expect(field.x - (nameBox.x + nameBox.width)).toBe(12)
  // The box is at the field column's left edge, and its help says what goes with it.
  expect(Math.abs(check.x - field.x)).toBeLessThan(1)
  await expect(testing).toHaveAccessibleDescription(/before it is released/)
  await expect(language).toHaveAccessibleDescription(/words change/)
  const help = settings.getByText(/before it is released/)
  expect(await help.evaluate((e) => getComputedStyle(e).fontSize)).toBe('12px')
  // Two subjects, one thin rule between them.
  await expect(settings.getByRole('separator')).toHaveCount(1)

  await editor.setViewportSize({ width: 500, height: 700 })
  const [above, below] = [await name.boundingBox(), await language.boundingBox()]
  expect(above.y + above.height).toBeLessThanOrEqual(below.y)
  expect(Math.abs(above.x - below.x)).toBeLessThan(1)
})
