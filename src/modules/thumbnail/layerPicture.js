const SAMPLE = 160
const PICTURE = 80 // twice the largest row, for a sharp screen
const SEEN = 24

/** The see-through-free stretches of one row, as [from, to). */
function runsIn(alpha, width, y) {
  const runs = []
  let from = -1
  for (let x = 0; x <= width; x++) {
    const on = x < width && alpha[y * width + x] > SEEN
    if (on && from < 0) from = x
    if (!on && from >= 0) {
      runs.push([from, x])
      from = -1
    }
  }
  return runs
}

const length = ([from, to]) => to - from
const overlap = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0])
const longest = (runs) => runs.reduce((best, run) => (length(run) > length(best) ? run : best), [0, 0])
const clamp = (value, max) => Math.min(Math.max(value, 0), max)

/**
 * The square to show of a cutout, in pixels of `alpha` (one byte per pixel): the head and
 * shoulders of the person who reaches highest. A photo with nothing cut out gives its middle.
 */
export function headSquare(alpha, width, height) {
  const middle = Math.min(width, height)
  const whole = { x: (width - middle) / 2, y: (height - middle) / 2, size: middle }
  const enough = Math.max(2, width * 0.02) // a stray pixel is not a head
  let top = 0
  while (top < height && length(longest(runsIn(alpha, width, top))) < enough) top++
  if (top === height) return whole
  let run = longest(runsIn(alpha, width, top))
  if (top === 0 && length(run) > width * 0.98) return whole
  let bottom = height - 1
  while (!runsIn(alpha, width, bottom).length) bottom--

  const person = bottom - top + 1
  const head = Math.max(1, Math.round(person * 0.15))
  let centres = 0
  let rows = 0
  for (let y = top; y < top + head; y++) {
    const next = runsIn(alpha, width, y).filter((other) => overlap(other, run) > 0)
    if (!next.length) break
    run = next.reduce((best, other) => (overlap(other, run) > overlap(best, run) ? other : best))
    centres += (run[0] + run[1]) / 2
    rows++
  }
  const size = Math.min(middle, Math.max(person * 0.45, middle * 0.1))
  return {
    x: clamp(centres / rows - size / 2, width - size),
    y: clamp(top - size * 0.08, height - size),
    size,
  }
}

function canvasOf(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/** A small picture of a photo or cutout for the layers list, as a data URL. `crop` as in imageCrop.ts. */
export async function drawLayerPicture(url, crop) {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  await img.decode()
  const { left = 0, top = 0, right = 0, bottom = 0 } = crop ?? {}
  const from = { x: left * img.naturalWidth, y: top * img.naturalHeight }
  const width = img.naturalWidth * (1 - left - right)
  const height = img.naturalHeight * (1 - top - bottom)

  const scale = SAMPLE / Math.max(width, height)
  const cols = Math.max(1, Math.round(width * scale))
  const rows = Math.max(1, Math.round(height * scale))
  const sample = canvasOf(cols, rows).getContext('2d')
  sample.drawImage(img, from.x, from.y, width, height, 0, 0, cols, rows)
  const rgba = sample.getImageData(0, 0, cols, rows).data
  const square = headSquare(Uint8Array.from({ length: cols * rows }, (_, i) => rgba[i * 4 + 3]), cols, rows)

  const picture = canvasOf(PICTURE, PICTURE)
  const ctx = picture.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  const size = square.size / scale
  ctx.drawImage(img, from.x + square.x / scale, from.y + square.y / scale, size, size, 0, 0, PICTURE, PICTURE)
  return picture.toDataURL()
}
