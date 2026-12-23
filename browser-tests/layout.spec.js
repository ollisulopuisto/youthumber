// Where things are on the page, measured: class names say what was meant, not what is shown.
import { expect, picture, selectionBar, test } from './app.js'

const STEPS = ['Setup', 'Faces', 'Edit', 'Export']
const step = (page, index) => page.locator('[role="tab"]').nth(index)
const basics = (page) =>
  page.locator('header > :first-child button:not([role="tab"])').evaluateAll((buttons) =>
    buttons.map((b) => { const { x, y, height } = b.getBoundingClientRect(); return [Math.round(x), Math.round(y + height / 2)] })
  )

for (const locale of ['en-US', 'fi-FI']) {
  for (const density of ['comfortable', 'compact']) {
    for (const width of [1024, 1359, 1360, 1440]) {
      test.describe(`${locale}, ${density}, ${width} px`, () => {
        test.use({ locale, density, viewport: { width, height: 800 } })
        test('the basic commands stay in one row and one place on every step', async ({ editor }) => {
          const first = await basics(editor)
          expect(first.length).toBe(7)
          const middles = first.map(([, y]) => y)
          expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(1)
          for (let i = 1; i < STEPS.length; i++) {
            await step(editor, i).click()
            await expect(step(editor, i)).toHaveAttribute('aria-selected', 'true')
            expect(await basics(editor), STEPS[i]).toEqual(first)
          }
        })
        test('nothing is wider than the window or its own control', async ({ editor }) => {
          for (let i = 0; i < STEPS.length; i++) {
            await step(editor, i).click()
            const cut = await editor.evaluate(() => [
              ...(document.documentElement.scrollWidth > innerWidth ? ['the page'] : []),
              ...[...document.querySelectorAll('button, label, h2, h3')]
                .filter((e) => e.clientWidth > 0 && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1)
                .map((e) => e.textContent),
            ])
            expect(cut, STEPS[i]).toEqual([])
          }
        })
      })
    }
  }
}

test.describe('in a narrow window', () => {
  test.use({ viewport: { width: 1024, height: 800 } })
  test('the selection bar follows when a step makes the toolbar shorter', async ({ editor }) => {
    const gap = async () => {
      const [bar, canvas] = [await selectionBar(editor).boundingBox(), await picture(editor).boundingBox()]
      return { bar: Math.round(bar.y - canvas.y), top: Math.round(canvas.y) }
    }
    const before = await gap()
    await step(editor, 2).click()
    await expect.poll(async () => (await gap()).top).not.toBe(before.top)
    await expect.poll(async () => (await gap()).bar).toBe(before.bar)
  })
})

test('on a desktop the whole picture and the controls show at once; the controls scroll alone', async ({ editor }) => {
  const canvas = await picture(editor).boundingBox()
  const properties = editor.locator('[aria-label="Properties"]')
  const side = await properties.locator('..').boundingBox()
  expect(canvas.width / canvas.height).toBeCloseTo(16 / 9, 1)
  expect(canvas.width).toBeGreaterThan(600)
  expect(canvas.x + canvas.width).toBeLessThanOrEqual(side.x)
  expect(side.y + side.height).toBeLessThanOrEqual(900)
  // The speakers take at most 40 % of the height, under the picture, and end where the window does.
  const speakers = await editor.getByText('Upload background photo').evaluate((e) => {
    const area = document.querySelector('[aria-label="Properties"]').parentElement.parentElement.lastElementChild
    const { y, height, right } = area.getBoundingClientRect()
    return { holds: area.contains(e), y, height, right }
  })
  expect(speakers.holds).toBe(true)
  expect(speakers.y).toBeGreaterThanOrEqual(canvas.y + canvas.height)
  expect(speakers.height).toBeLessThanOrEqual(361)
  expect(speakers.y + speakers.height).toBeLessThanOrEqual(900)
  expect(speakers.right).toBeLessThanOrEqual(side.x + 1)
  await editor.mouse.move(side.x + 200, side.y + 400)
  await editor.mouse.wheel(0, 400)
  await expect.poll(() => properties.locator('..').evaluate((e) => e.scrollTop)).toBeGreaterThan(100)
  expect((await picture(editor).boundingBox()).y).toBe(canvas.y)
})

test('9:16 shows a tall picture, whole', async ({ editor }) => {
  await editor.getByRole('button', { name: '9:16' }).click()
  await expect.poll(async () => { const b = await picture(editor).boundingBox(); return b.width / b.height }).toBeCloseTo(9 / 16, 1)
  const area = await editor.locator('header').boundingBox()
  const box = await picture(editor).boundingBox()
  expect(box.y).toBeGreaterThan(area.y + area.height)
  expect(box.y + box.height).toBeLessThan(900)
})
