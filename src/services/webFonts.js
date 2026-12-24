// The web fonts load on demand, from a list (index.html) that itself arrives after the page.

/** The list of web fonts while it is on its way. index.html sets `media` to all once it is
 * here, and removes the link if it fails. */
const pendingList = () => document.querySelector('link[rel="stylesheet"][media="print"]')

/**
 * Null when `font` (as in CSS, "bold 64px Anton") can be drawn now. Otherwise a promise that
 * settles once it can, or once it is clear that it never will.
 */
export function webFontArrival(font) {
  if (!document.fonts) return null
  const list = pendingList()
  // Offline, a font that is in the list still fails to load; the system's font then stays.
  const load = () => document.fonts.load(font).catch(() => {})
  // Without the list, check() says yes to every font: it knows of none that is missing.
  if (!list) return document.fonts.check(font) ? null : load()
  return new Promise((resolve) => {
    list.addEventListener('load', resolve, { once: true })
    list.addEventListener('error', resolve, { once: true })
  }).then(load)
}
