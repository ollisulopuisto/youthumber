import { expect, layer, test } from './app.js'

test('Tab shows the focus ring on every control it reaches, none of it cut off', async ({ editor }) => {
  await editor.locator('header input').first().focus()
  const seen = new Set()
  const bad = []
  for (let i = 0; i < 60; i++) {
    const at = await editor.evaluate(() => {
      const e = document.activeElement
      if (e === document.body) return null
      const style = getComputedStyle(e)
      const width = parseFloat(style.outlineWidth)
      const reach = width + parseFloat(style.outlineOffset)
      const box = e.getBoundingClientRect()
      let cut = false
      for (let p = e.parentElement; p; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== 'hidden') continue
        const c = p.getBoundingClientRect()
        if (box.left - reach < c.left - 1 || box.right + reach > c.right + 1 || box.top - reach < c.top - 1 || box.bottom + reach > c.bottom + 1) cut = true
      }
      const name = e.getAttribute('aria-label') || e.textContent.slice(0, 40) || e.tagName
      return { name, ring: style.outlineStyle === 'solid' && width === 2, cut }
    })
    if (at) {
      seen.add(at.name)
      if (!at.ring || at.cut) bad.push(at)
    }
    await editor.keyboard.press('Tab')
  }
  expect(seen.size).toBeGreaterThan(20)
  expect(bad).toEqual([])
})

test('a layer shows its buttons when pointed at or reached by keyboard, not before', async ({ editor }) => {
  const row = layer(editor, 'Left · Host')
  const button = row.getByRole('button').first()
  const opacity = () => button.evaluate((e) => getComputedStyle(e).opacity)
  await editor.mouse.move(5, 5)
  await expect.poll(opacity).toBe('0')
  await row.hover()
  await expect.poll(opacity).toBe('1')
  await editor.mouse.move(5, 5)
  await expect.poll(opacity).toBe('0')
  await button.focus()
  await expect.poll(opacity).toBe('1')
})

for (const [density, heights] of [['comfortable', [40, 32, 28]], ['compact', [26, 22, 18]]]) {
  test.describe(density, () => {
    test.use({ density })
    test('controls are as high as Selkeä says, in the top row, the toolbar and a panel', async ({ editor }) => {
      const height = (locator) => locator.evaluate((e) => e.offsetHeight)
      const measured = await Promise.all([
        height(editor.getByRole('button', { name: 'Save', exact: true })),
        height(editor.getByLabel('Layout', { exact: true })),
        height(editor.locator('button', { hasText: '+ Bug' })),
      ])
      expect(measured).toEqual(heights)
    })
  })
}

test('a saved project is there after a reload', async ({ editor }) => {
  await editor.getByLabel('Project name').fill('Kept')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.getByRole('status').filter({ hasText: /saved/i })).toBeAttached()
  await editor.reload()
  await expect(editor.getByLabel('Project name')).toHaveValue('Kept')
})
