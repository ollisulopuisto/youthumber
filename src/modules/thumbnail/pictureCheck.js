// Looks for what makes a thumbnail hard to read. The idea of a check that warns of low contrast,
// tiny text and soft photos is from OpenTempl (https://github.com/noah-thing/opentempl, MIT), and
// that of shrinking a text to fit from OpenDesign (https://github.com/clawnify/OpenDesign, MIT);
// the code is our own.
import { coveredAreas, LISTED_WIDTH } from './safeAreas'

/** Letters lower than this, in px, cannot be read in the narrowest list. */
const SMALLEST_LETTER = 6
/** WCAG's limit for large text. */
const ENOUGH_CONTRAST = 3
/** A text may lie on this share of pixels too like it before it is hard to read. */
const SPOTS_ALLOWED = 0.3
/** Images are soft from here on: each of their pixels covers more than 2×2 in the largest file. */
const MOST_ENLARGED = 2
/** Room kept around a text that is fitted in, as a share of the canvas's shorter side. */
const MARGIN = 0.03

/**
 * What to fix in the picture: `{ kind, layerId }`, texts first.
 * texts: `{ layerId, box, letterSize, readable }` with the box and the font's size in canvas px.
 * images: `{ layerId, enlarged }`, 1 being the image's own size in the largest file.
 */
export function checkPicture({ canvas, texts, images }) {
  const findings = []
  const covered = coveredAreas(canvas).filter((area) => area.keepTextOut)
  for (const { layerId, box, letterSize, readable: standsOut } of texts) {
    // A text's box has some empty room above and below the letters.
    const slack = letterSize * 0.15
    const outside =
      box.left < -slack || box.top < -slack ||
      box.left + box.width > canvas.width + slack || box.top + box.height > canvas.height + slack
    if (outside) findings.push({ kind: 'outside', layerId })
    else if (covered.some((area) => overlap(area, box, slack))) findings.push({ kind: 'covered', layerId })
    if ((letterSize * LISTED_WIDTH) / canvas.width < SMALLEST_LETTER) findings.push({ kind: 'small', layerId })
    if (!standsOut) findings.push({ kind: 'contrast', layerId })
  }
  for (const { layerId, enlarged } of images) {
    if (enlarged > MOST_ENLARGED) findings.push({ kind: 'soft', layerId })
  }
  return findings
}

function overlap(a, b, slack) {
  return (
    a.left < b.left + b.width - slack && b.left + slack < a.left + a.width &&
    a.top < b.top + b.height - slack && b.top + slack < a.top + a.height
  )
}

/**
 * How to bring `box` inside the canvas: shrink it around its middle by `scale`, then move it by
 * `dx`, `dy`. Null when it is inside already.
 */
export function fitInside(box, canvas) {
  const tiny = 0.5
  if (box.left >= -tiny && box.top >= -tiny && box.left + box.width <= canvas.width + tiny && box.top + box.height <= canvas.height + tiny) {
    return null
  }
  const margin = MARGIN * Math.min(canvas.width, canvas.height)
  const scale = Math.min(1, (canvas.width - 2 * margin) / box.width, (canvas.height - 2 * margin) / box.height)
  const move = (start, size, room) => {
    const from = start + (size * (1 - scale)) / 2
    if (start >= 0 && start + size <= room) return 0
    return Math.min(Math.max(from, margin), room - margin - size * scale) - from
  }
  return { scale, dx: move(box.left, box.width, canvas.width), dy: move(box.top, box.height, canvas.height) }
}

function luminance([r, g, b]) {
  const linear = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** WCAG contrast of two colours, `[r, g, b]` each: 1 to 21. */
export const contrastRatio = (a, b) => ratio(luminance(a), luminance(b))

/**
 * Whether a text stands out. inks: every colour its letters have. edge: the colour around the
 * letters (an outline or a side), if there is one. behind: RGBA pixels of what is under it.
 */
export function readable({ inks, edge, behind }) {
  return inks.every((ink) => {
    if (edge && contrastRatio(ink, edge) >= ENOUGH_CONTRAST) return true
    const own = luminance(ink)
    let alike = 0
    for (let i = 0; i < behind.length; i += 4) {
      if (ratio(own, luminance([behind[i], behind[i + 1], behind[i + 2]])) < ENOUGH_CONTRAST) alike++
    }
    return alike <= (behind.length / 4) * SPOTS_ALLOWED
  })
}
