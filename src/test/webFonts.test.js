// When a text can be drawn in its own font. That the app's policy lets the list in, and that the
// headline is drawn again, is tested in browser-tests/.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let requestWebFonts, webFontArrival
beforeEach(async () => {
  vi.resetModules()
  document.head.replaceChildren()
  document.fonts = { check: () => true, load: vi.fn().mockResolvedValue([]) }
  ;({ requestWebFonts, webFontArrival } = await import('../services/webFonts'))
})
afterEach(() => {
  delete document.fonts
})

const list = () => document.querySelector('link[rel="stylesheet"]')

it('waits for the list of fonts, then for the font', async () => {
  requestWebFonts()
  const arrival = webFontArrival('bold 64px Anton')
  expect(document.fonts.load).not.toHaveBeenCalled()
  list().dispatchEvent(new Event('load'))
  await arrival
  expect(document.fonts.load).toHaveBeenCalledWith('bold 64px Anton')
  expect(list().media).toBe('all')
})

it('does not go on waiting for a list that failed to come', async () => {
  requestWebFonts()
  const arrival = webFontArrival('bold 64px Anton')
  list().dispatchEvent(new Event('error'))
  await arrival
  expect(webFontArrival('bold 64px Anton')).toBe(null)
})
