// The web fonts load on demand, from a list that itself arrives after the page.

const FAMILIES = [
  'Abril+Fatface',
  'Anton',
  'Archivo+Black',
  'Barlow+Condensed:wght@400;500;600;700',
  'Bebas+Neue',
  'Bodoni+Moda:wght@400;500;600;700',
  'Cinzel:wght@400;500;600;700',
  'Cormorant:wght@400;500;600;700',
  'DM+Serif+Display',
  'EB+Garamond:wght@400;500;600;700',
  'Jost:wght@400;500;600;700',
  'Libre+Baskerville:wght@400;700',
  'Lora:wght@400;500;600;700',
  'Merriweather:wght@400;700',
  'Montserrat:wght@400;700;800;900',
  'Nunito:wght@400;500;600;700',
  'Oswald:wght@400;700',
  'Playfair+Display:wght@400;700',
  'Poppins:wght@400;500;600;700;900',
  'Rajdhani:wght@400;500;600;700',
  'Roboto+Condensed:wght@400;700',
  'Rubik:wght@400;500;600;700;900',
  'Space+Grotesk:wght@400;500;600;700',
  'Inter:wght@400;700;900',
  'League+Spartan:wght@400;700;900',
  'Bangers',
  'Luckiest+Guy',
]

/** Settles once the list is here or has failed; null when nobody needs to wait for it. */
let pendingList = null

/** Asks for the list of web fonts, without holding up the page. A script does it: the app's
 * content security policy refuses `onload` in the HTML itself. */
export function requestWebFonts() {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  // For print it does not hold up the drawing of the page.
  link.media = 'print'
  link.href = `https://fonts.googleapis.com/css2?${FAMILIES.map((family) => `family=${family}`).join('&')}&display=swap`
  pendingList = new Promise((resolve) => {
    link.onload = () => {
      link.media = 'all'
      resolve()
    }
    link.onerror = resolve
  }).then(() => {
    pendingList = null
  })
  document.head.append(link)
}

/** The fonts that are known to be here. */
const arrived = new Set()

/**
 * Null when `font` (as in CSS, "bold 64px Anton") can be drawn now. Otherwise a promise that
 * settles once it can, or once it is clear that it never will.
 */
export function webFontArrival(font) {
  if (!document.fonts) return null
  // Offline, a font that is in the list still fails to load; the system's font then stays.
  const load = () => document.fonts.load(font).then(() => arrived.add(font), () => {})
  if (pendingList) return pendingList.then(load)
  // Not document.fonts.check(): in WebKit it says yes while the font is still on its way, and
  // measuring a text is enough to send for it. The widths of the fallback then stayed for good.
  return arrived.has(font) ? null : load()
}
