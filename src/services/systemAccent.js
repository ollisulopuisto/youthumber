// The page follows the Mac (Selkeä, "Using the tokens in an app"): light or dark from the
// system, and the accent colour the person chose in System Settings. A browser tab has no
// desktop app to ask and keeps the teal of selkea-tokens.css.
//
// The accent is never used as it is, except to fill a button: a raw yellow fails contrast as
// text. Each accent token keeps the OKLCH lightness of its teal value and takes its hue and
// chroma from the accent, shifted and scaled as the teal's are, so the contrasts the themes
// were tuned for hold for all eight Mac accents (selkeaTokens.test.ts). The method is Kuulas's
// (ui/system-accent.js), here on the semantic tokens of tokens-vars.css.

/** The teal the others are measured from: `--accent` of the light theme. */
export const ACCENT_BASE = '#07705f'
const SHADED = ['--accent', '--accent-text', '--accent-subtle', '--focus-ring']
const FILL = ['--accent-fill', '--accent-fill-hover', '--text-on-accent-fill']
/** How far hover moves the fill's lightness, away from the text on it. */
const HOVER_STEP = 0.05

const HEX = /^#[0-9a-f]{6}$/i
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

/** sRGB (0..1) to OKLCH [L, C, H in radians] (Björn Ottosson's OKLab). */
function toOklch(rgb) {
  const [lr, lg, lb] = rgb.map(toLinear)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, b), Math.atan2(b, a)]
}

function linearRgb(L, C, H) {
  const a = C * Math.cos(H)
  const b = C * Math.sin(H)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const inGamut = (rgb) => rgb.every((v) => v >= -1e-6 && v <= 1 + 1e-6)

/** OKLCH to #rrggbb, lowering the chroma until it fits; the lightness never moves. */
function fromOklch(L, C, H) {
  let rgb = linearRgb(L, C, H)
  if (!inGamut(rgb)) {
    let [lo, hi] = [0, C]
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2
      if (inGamut(linearRgb(L, mid, H))) lo = mid
      else hi = mid
    }
    rgb = linearRgb(L, lo, H)
  }
  return toHex(rgb.map((v) => toGamma(Math.min(1, Math.max(0, v)))))
}

const luminance = (rgb) => {
  const [r, g, b] = rgb.map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * The accent tokens for the accent `hex`, a Map name -> #rrggbb, or null when it cannot be
 * read. `fallback(name)` is a token's teal value in the current theme.
 */
export function accentTokens(hex, fallback) {
  if (!HEX.test(hex ?? '')) return null
  const accent = parse(hex)
  const [accentL, accentC, accentH] = toOklch(accent)
  const [, baseC, baseH] = toOklch(parse(ACCENT_BASE))
  const out = new Map()
  for (const name of SHADED) {
    const teal = String(fallback(name) ?? '').trim()
    if (!HEX.test(teal)) return null
    const [L, C, H] = toOklch(parse(teal))
    out.set(name, fromOklch(L, (C * accentC) / baseC, H + accentH - baseH))
  }
  // Black or white, whichever reads better; one of them always reaches 4.5:1.
  const light = luminance(accent)
  const white = 1.05 / (light + 0.05) >= (light + 0.05) / 0.05
  const hover = Math.min(1, Math.max(0, accentL + (white ? -HOVER_STEP : HOVER_STEP)))
  out.set('--accent-fill', hex.toLowerCase())
  out.set('--accent-fill-hover', fromOklch(hover, accentC, accentH))
  out.set('--text-on-accent-fill', toHex(white ? [1, 1, 1] : [0, 0, 0]))
  return out
}

const root = () => document.documentElement
const fromStylesheet = (name) => getComputedStyle(root()).getPropertyValue(name)
/** Tells whoever paints on a canvas to read the colours again. */
const announce = () => window.dispatchEvent(new Event('appearancechange'))

/** Asks the desktop app for the accent and applies it. Returns whether one is set. */
export async function syncSystemAccent(read = fromStylesheet) {
  let accent = null
  try {
    accent = await window.pywebview?.api?.system_accent?.()
  } catch (err) {
    console.warn('Could not read the system accent:', err)
  }
  // Removed first: the teal is then read from the stylesheet, its one source.
  for (const name of [...SHADED, ...FILL]) root().style.removeProperty(name)
  const tokens = accentTokens(accent, read)
  for (const [name, value] of tokens ?? []) root().style.setProperty(name, value)
  announce()
  return tokens !== null
}

/**
 * Keeps the page in the system's light or dark and in its accent. Asks for the accent again
 * when the window comes to the front, where a change in System Settings shows.
 */
export function followSystemAppearance() {
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)')
  const setTheme = () => {
    root().dataset.theme = dark?.matches ? 'dark' : 'light'
    void syncSystemAccent()
    announce()
  }
  const sync = () => void syncSystemAccent()
  setTheme()
  dark?.addEventListener('change', setTheme)
  window.addEventListener('focus', sync)
  window.addEventListener('pywebviewready', sync)
  return () => {
    dark?.removeEventListener('change', setTheme)
    window.removeEventListener('focus', sync)
    window.removeEventListener('pywebviewready', sync)
  }
}
