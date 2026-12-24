import { createRequire } from 'node:module'
import { test as base, expect } from '@playwright/test'

const montserrat = createRequire(import.meta.url).resolve('@fontsource/montserrat/files/montserrat-latin-700-normal.woff2')

/**
 * `editor` opens the app with a new project, and fails the test on any error the page throws and
 * on anything the app's content security policy refuses.
 * Set `density` or `locale` with `test.use`.
 */
export const test = base.extend({
  density: ['comfortable', { option: true }],
  editor: async ({ page, density }, run) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) errors.push(message.text())
    })
    await page.addInitScript((value) => {
      localStorage.setItem('density', value)
      localStorage.setItem('whats-new-seen', '99.12.31.1')
    }, density)
    await serveFonts(page)
    await page.goto('/')
    await expect(selectionBar(page)).toBeVisible()
    await headlineFont(page)
    await run(page)
    expect(errors).toEqual([])
  },
})

export { expect }

/** Stands in for Google Fonts, with the headline's font only. `late` ('list' or 'font') comes
 * once `arrived` is settled. */
export async function serveFonts(page, late, arrived) {
  await page.route('https://fonts.googleapis.com/**', async (route) => {
    if (late === 'list') await arrived
    await route.fulfill({
      contentType: 'text/css',
      body: '@font-face { font-family: Montserrat; font-weight: 700; src: url(https://fonts.gstatic.com/m.woff2) }',
    })
  })
  await page.route('https://fonts.gstatic.com/**', async (route) => {
    if (late === 'font') await arrived
    await route.fulfill({ path: montserrat, contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' } })
  })
}

/** Waits until the headline's font is there and the page has been drawn with it. */
export const headlineFont = (page) =>
  page.waitForFunction(() => [...document.fonts].some((face) => face.family.includes('Montserrat') && face.status === 'loaded'))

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
