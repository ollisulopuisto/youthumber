import { test as base, expect } from '@playwright/test'

/**
 * `editor` opens the app with a new project, and fails the test on any error the page throws.
 * Set `density` or `locale` with `test.use`.
 */
export const test = base.extend({
  density: ['comfortable', { option: true }],
  editor: async ({ page, density }, run) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript((value) => {
      localStorage.setItem('density', value)
      localStorage.setItem('whats-new-seen', '99.12.31.1')
    }, density)
    await page.goto('/')
    await expect(selectionBar(page)).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await run(page)
    expect(errors).toEqual([])
  },
})

export { expect }

// Fabric's upper canvas takes the pointer; it lies over the drawn one.
export const picture = (page) => page.locator('canvas.upper-canvas')
export const selectionBar = (page) => page.locator('body > [role="toolbar"]')
export const layer = (page, name) => page.getByRole('option').filter({ hasText: name })

/** The rotate handle of the selected object, in page pixels: the topmost white mark straight
 * above the object's middle, read from the drawn picture. */
export async function rotateHandle(page) {
  return page.locator('canvas.lower-canvas').evaluate((canvas) => {
    const box = canvas.getBoundingClientRect()
    const x = Math.round(canvas.width / 2)
    const column = canvas.getContext('2d').getImageData(x, 0, 1, canvas.height).data
    let top = 0
    while (top < canvas.height && column[top * 4] < 200) top++
    if (top === canvas.height) throw new Error('no mark in the middle of the picture')
    const scale = box.height / canvas.height
    return { x: box.left + box.width / 2, y: box.top + top * scale + 4 }
  })
}

/** Moves by hand, in steps, as a person drags. */
export async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 })
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
}
