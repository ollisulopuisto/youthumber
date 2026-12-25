/** The longest side a photo keeps. The largest export is 1920 pixels; this leaves room to zoom in. */
const MAX_SIDE = 2560

/**
 * Makes a photo ready for a project: `{ url, width, height }`. One larger than MAX_SIDE is
 * made smaller, since every later step (cutout, mask, saving) costs by the pixel. It becomes
 * a JPEG, or a PNG if something in it is see-through. Others keep their exact bytes.
 */
export async function fitPhoto(url) {
  const img = await new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
  const scale = MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight)
  if (scale >= 1) return { url, width: img.naturalWidth, height: img.naturalHeight }

  const canvas = document.createElement('canvas')
  const width = (canvas.width = Math.round(img.naturalWidth * scale))
  const height = (canvas.height = Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, width, height)
  const small = seeThrough(url, ctx, width, height) ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.95)
  canvas.width = canvas.height = 0 // WebKit keeps the pixels until the element is collected
  return { url: small, width, height }
}

function seeThrough(url, ctx, width, height) {
  if (url.startsWith('data:image/jpeg')) return false
  const { data } = ctx.getImageData(0, 0, width, height)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}
