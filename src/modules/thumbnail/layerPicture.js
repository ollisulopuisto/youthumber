const SAMPLE = 160
const SEEN = 24
const PICTURE = { width: 96, height: 64 } // twice the box in the row, for a sharp screen

/** The box around everything that can be seen in `alpha` (one byte per pixel); all of it when nothing can. */
export function contentBox(alpha, width, height) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] <= SEEN) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      bottom = y
    }
  }
  if (right < 0) return { x: 0, y: 0, width, height }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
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
  const box = contentBox(Uint8Array.from({ length: cols * rows }, (_, i) => rgba[i * 4 + 3]), cols, rows)

  const shown = { width: box.width / scale, height: box.height / scale }
  const fit = Math.min(PICTURE.width / shown.width, PICTURE.height / shown.height)
  const picture = canvasOf(Math.max(1, Math.round(shown.width * fit)), Math.max(1, Math.round(shown.height * fit)))
  const ctx = picture.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, from.x + box.x / scale, from.y + box.y / scale, shown.width, shown.height, 0, 0, picture.width, picture.height)
  return picture.toDataURL()
}
