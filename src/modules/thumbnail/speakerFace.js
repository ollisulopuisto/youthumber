import { detectFaces } from '../../services/faces'
import { faceToPixels, pickFace } from './headSize'

const GRID_COLS = 64

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
}

async function toDataUrl(url) {
  if (url.startsWith('data:')) return url
  const blob = await (await fetch(url)).blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/** The cutout's alpha as a coarse grid, for telling which face belongs to the person. */
async function alphaGrid(cutoutUrl) {
  const img = await loadImage(cutoutUrl)
  const cols = GRID_COLS
  const rows = Math.max(1, Math.round((GRID_COLS * img.naturalHeight) / img.naturalWidth))
  const canvas = document.createElement('canvas')
  canvas.width = cols
  canvas.height = rows
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, cols, rows)
  const rgba = ctx.getImageData(0, 0, cols, rows).data
  const data = new Uint8Array(cols * rows)
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 3]
  return { cols, rows, data }
}

/**
 * The speaker's own face in source-image pixels (`{ cx, cy, height }`) plus the image's
 * size, or null when none is found. A photo can hold several people; the face sitting on
 * the speaker's cutout is theirs. Without a cutout the largest face is used.
 */
export async function measureSpeakerFace(speaker) {
  const source = await toDataUrl(speaker.sourceImageUrl)
  const faces = await detectFaces(source)
  if (!faces.length) return null
  const img = await loadImage(speaker.sourceImageUrl)
  const imageSize = { width: img.naturalWidth, height: img.naturalHeight }
  const face = speaker.cutoutUrl ? pickFace(faces, await alphaGrid(speaker.cutoutUrl)) : faces[0]
  return face ? { face: faceToPixels(face, imageSize), imageSize } : null
}
