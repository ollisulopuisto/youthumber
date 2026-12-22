import { headCenterOnCanvas } from './headSize'

const SAMPLE_WIDTH = 240
const ALPHA_THRESHOLD = 24

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
}

/**
 * Finds the bounding box of the visible (non-transparent) person pixels in a
 * background-removal cutout. The alpha channel of the cutout IS the Vision
 * segmentation mask, so this bbox reflects where the CoreML/Vision engine
 * detected the subject.
 */
export async function computeCutoutBBox(cutoutUrl) {
  const img = await loadImage(cutoutUrl)
  const width = img.naturalWidth
  const height = img.naturalHeight
  if (!width || !height) return null

  const scaleDown = SAMPLE_WIDTH / width
  const sampleW = Math.max(1, Math.round(width * scaleDown))
  const sampleH = Math.max(1, Math.round(height * scaleDown))

  const canvas = document.createElement('canvas')
  canvas.width = sampleW
  canvas.height = sampleH
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, sampleW, sampleH)

  let data
  try {
    data = ctx.getImageData(0, 0, sampleW, sampleH).data
  } catch {
    return null
  }

  let minX = sampleW
  let minY = sampleH
  let maxX = -1
  let maxY = -1

  // Optimization: Scan rows from the top with direct pointer progression to find minY,
  // returning early if the entire frame is transparent.
  topScan: for (let y = 0; y < sampleH; y++) {
    let idx = y * sampleW * 4 + 3
    for (let x = 0; x < sampleW; x++, idx += 4) {
      if (data[idx] > ALPHA_THRESHOLD) {
        minY = y
        break topScan
      }
    }
  }

  if (minY === sampleH) return null

  // Optimization: Scan rows from the bottom to find maxY, stopping at minY.
  bottomScan: for (let y = sampleH - 1; y >= minY; y--) {
    let idx = y * sampleW * 4 + 3
    for (let x = 0; x < sampleW; x++, idx += 4) {
      if (data[idx] > ALPHA_THRESHOLD) {
        maxY = y
        break bottomScan
      }
    }
  }

  // Optimization: Restrict column scans to active rows [minY, maxY], hoist rowBase,
  // and shrink inner horizontal search intervals via early break.
  for (let y = minY; y <= maxY; y++) {
    const rowBase = y * sampleW * 4 + 3
    for (let x = 0; x < minX; x++) {
      if (data[rowBase + x * 4] > ALPHA_THRESHOLD) {
        minX = x
        break
      }
    }
    for (let x = sampleW - 1; x > maxX; x--) {
      if (data[rowBase + x * 4] > ALPHA_THRESHOLD) {
        maxX = x
        break
      }
    }
  }

  if (maxX < minX || maxY < minY) return null

  return {
    width,
    height,
    nx1: minX / sampleW,
    ny1: minY / sampleH,
    nx2: (maxX + 1) / sampleW,
    ny2: (maxY + 1) / sampleH,
  }
}

/**
 * Computes a transform that puts the detected person's centre on the slot's
 * `frame` target (`{ centerX, centerY, personHeight }`, from the current layout)
 * and scales them to that height.
 */
export function computeAutoFrameTransform(bbox, frame) {
  const { width, height, nx1, ny1, nx2, ny2 } = bbox

  const personWidthPx = (nx2 - nx1) * width
  const personHeightPx = (ny2 - ny1) * height
  if (personWidthPx <= 0 || personHeightPx <= 0) return null

  const personCenterXPx = ((nx1 + nx2) / 2) * width
  const personCenterYPx = ((ny1 + ny2) / 2) * height
  const imageCenterXPx = width / 2
  const imageCenterYPx = height / 2

  const { centerX: targetX, centerY: targetY, personHeight } = frame
  const scale = personHeight / personHeightPx

  const offsetX = (personCenterXPx - imageCenterXPx) * scale
  const offsetY = (personCenterYPx - imageCenterYPx) * scale

  return {
    x: Math.round(targetX - offsetX),
    y: Math.round(targetY - offsetY),
    scaleX: Number(scale.toFixed(3)),
    scaleY: Number(scale.toFixed(3)),
  }
}

const personIn = ({ nx1, ny1, nx2, ny2, width, height }) => ({
  cx: ((nx1 + nx2) / 2) * width,
  cy: ((ny1 + ny2) / 2) * height,
  height: (ny2 - ny1) * height,
})

/** The inverse of auto-framing: where a placed cutout's person is on the canvas, and how tall. */
export function computePersonFrame(bbox, transform) {
  const person = personIn(bbox)
  const { x, y } = headCenterOnCanvas(transform, bbox, person)
  return { centerX: x, centerY: y, personHeight: person.height * transform.scaleY }
}

/**
 * Puts the person exactly on `frame`, given the layer's own rotation, flip and stretch
 * (which stay as they are). Unlike auto-frame this is used to keep a hand-made placement.
 */
export function computeFrameTransform(bbox, frame, { rotation = 0, flipX = false, scaleX = 1, scaleY = 1 } = {}) {
  const person = personIn(bbox)
  if (person.height <= 0) return null
  const scale = frame.personHeight / person.height
  const scales = { scaleX: scale * (scaleX / scaleY), scaleY: scale }
  const offset = headCenterOnCanvas({ x: 0, y: 0, ...scales, rotation, flipX }, bbox, person)
  return { x: frame.centerX - offset.x, y: frame.centerY - offset.y, ...scales }
}

/** Computes a nice auto-framed transform for a speaker cutout, or null if detection failed. */
export async function autoFrameSpeaker(cutoutUrl, frame) {
  const bbox = await computeCutoutBBox(cutoutUrl)
  if (!bbox) return null
  return computeAutoFrameTransform(bbox, frame)
}
