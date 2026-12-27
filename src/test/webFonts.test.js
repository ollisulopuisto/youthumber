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

it('waits for a font on its way, though WebKit says it is ready as soon as it is asked for', async () => {
  let arrive
  document.fonts.load.mockReturnValue(new Promise((resolve) => { arrive = resolve }))
  const first = webFontArrival('400 64px Anton')
  const second = webFontArrival('400 64px Anton')
  expect(first).not.toBe(null)
  expect(second).not.toBe(null)
  arrive([{}])
  await first
  expect(webFontArrival('400 64px Anton')).toBe(null)
  expect(webFontArrival('400 64px Bangers')).not.toBe(null)
})

it('asks again for a font that failed to load', async () => {
  document.fonts.load.mockRejectedValueOnce(new Error('offline'))
  await webFontArrival('400 64px Anton')
  expect(webFontArrival('400 64px Anton')).not.toBe(null)
})
