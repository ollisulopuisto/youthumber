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
  const row = layer(editor, 'Left · Person 1')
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

const HEIGHTS = {
  comfortable: { top: 40, toolbar: 32, panel: 28 },
  compact: { top: 26, toolbar: 22, panel: 18 },
}
for (const [density, heights] of Object.entries(HEIGHTS)) {
  test.describe(density, () => {
    test.use({ density })
    test('every control is as high as Selkeä says, in the top row, the toolbar and the panels', async ({ editor }) => {
      const controls = await editor.evaluate(() =>
        [...document.querySelectorAll('header button, header select, header input, .controls-sm button, .controls-sm select, .controls-sm input[type="text"]')]
          // Not a line of text: a colour to pick, and the areas a photo is dropped on.
          .filter((e) => e.offsetHeight && !e.matches('.swatch, [aria-label^="Upload"]') && !/^Upload/.test(e.textContent))
          .map((e) => ({
            name: e.getAttribute('aria-label') || e.textContent,
            place: e.closest('.controls-lg') ? 'top' : e.closest('.controls-sm') ? 'panel' : 'toolbar',
            height: e.offsetHeight,
          }))
      )
      for (const place of Object.keys(heights)) expect(controls.filter((c) => c.place === place).length).toBeGreaterThan(5)
      expect(controls.filter((c) => c.height !== heights[c.place])).toEqual([])
    })
  })
}

// macOS draws a menulist its own way and passes over min-height; Chromium does not, so the look
// itself is asked for here.
test('a drop-down list is drawn by the app, and the names over the controls are in line', async ({ editor }) => {
  for (const step of ['Setup', 'Edit', 'Export']) {
    await editor.getByRole('tab', { name: step }).click()
    const panel = editor.getByRole('tabpanel')
    const lists = await panel.locator('select').evaluateAll((all) =>
      all.map((list) => ({ look: getComputedStyle(list).appearance, arrow: !!list.parentElement.querySelector('svg') })))
    expect(lists.length).toBeGreaterThan(0)
    for (const list of lists) expect(list).toEqual({ look: 'none', arrow: true })
    const tops = await panel.evaluate((node) => [...node.children].map((group) => group.firstElementChild.getBoundingClientRect().top))
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(0.5)
  }
})

test('a saved project is there after a reload', async ({ editor }) => {
  await editor.getByLabel('Project name').fill('Kept')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.getByRole('status').filter({ hasText: /saved/i })).toBeAttached()
  await editor.reload()
  await expect(editor.getByLabel('Project name')).toHaveValue('Kept')
})
