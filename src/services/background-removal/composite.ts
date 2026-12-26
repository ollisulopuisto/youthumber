export interface CompositeOptions {
  opacity?: number // 0 to 1, default 1
  threshold?: number // 0 to 255, if specified clips mask values below threshold to 0
  feather?: number // feather radius in pixels (optional)
  /** Hand-painted corrections laid over the automatic mask (see applyManualEdits). */
  manualMask?: HTMLImageElement | HTMLCanvasElement | ImageBitmap | null
}

/**
 * Applies a mask (grayscale or RGBA) to source RGBA pixels.
 * Replaces the source alpha channel with the mask intensity.
 */
export function applyMaskToImageData(
  sourceRgba: Uint8ClampedArray,
  maskData: Uint8ClampedArray,
  width: number,
  height: number,
  options: CompositeOptions = {}
): Uint8ClampedArray<ArrayBuffer> {
  const { opacity = 1, threshold } = options
  const totalPixels = width * height

  // Optimization: Clone source pixel data in a single native bulk memory copy
  // (new Uint8ClampedArray(sourceRgba)). This avoids 3 manual byte reads and
  // 3 manual byte writes (R, G, B channels) across millions of iterations in JS.
  const output = new Uint8ClampedArray(sourceRgba)
  const isGrayscale = maskData.length === totalPixels
  const hasThreshold = threshold !== undefined
  const threshVal = hasThreshold ? threshold : 0
  const fullOpacity = opacity === 1

  // Only update the alpha channel per pixel.
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4

    // Determine mask value: mask can be grayscale (1 byte/pixel) or RGBA (R=G=B)
    let maskVal = isGrayscale ? maskData[i] : maskData[idx]

    if (hasThreshold && maskVal < threshVal) {
      maskVal = 0
    }

    const alphaIdx = idx + 3
    const sourceAlpha = sourceRgba[alphaIdx]

    // Fast path: for fully opaque source pixels and opacity=1, avoid float div/mul/round.
    output[alphaIdx] =
      fullOpacity && sourceAlpha === 255
        ? maskVal
        : Math.round(maskVal * opacity * (sourceAlpha / 255))
  }

  return output
}

/**
 * Blurs a mask in place, close to a Gaussian whose standard deviation is `radius` pixels.
 * Not ctx.filter: WebKit, the Mac app's window, ignores it. Beyond the photo's edges the
 * mask goes on as it is there, so a person cut off by the frame does not fade out.
 */
export function featherMask(rgba: Uint8ClampedArray, width: number, height: number, radius: number): void {
  const from = new Float32Array(width * height)
  const to = new Float32Array(width * height)
  for (let i = 0; i < from.length; i++) from[i] = rgba[i * 4]
  // Three averages over a sliding window look like a Gaussian and cost the same at any
  // radius. The window reaches `whole` pixels each way, and the next ones count in `part`:
  // just enough for the three to spread as much as the Gaussian.
  const spread = radius * radius
  const whole = Math.floor((Math.sqrt(4 * spread + 1) - 1) / 2)
  const part = ((2 * whole + 1) * (spread - whole * (whole + 1))) / (6 * (whole + 1) ** 2 - 2 * spread)
  const scale = 1 / (2 * whole + 1 + 2 * part)
  const sums = new Float32Array(width)
  const row = (y: number) => Math.min(height - 1, Math.max(0, y)) * width
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) {
      const first = y * width
      const last = first + width - 1
      let sum = 0
      for (let k = -whole; k <= whole; k++) sum += from[Math.min(last, Math.max(first, first + k))]
      for (let i = first; i <= last; i++) {
        const next = i + whole + 1
        const after = from[next > last ? last : next]
        const before = from[i - whole - 1 < first ? first : i - whole - 1]
        to[i] = (sum + part * (before + after)) * scale
        sum += after - from[i - whole < first ? first : i - whole]
      }
    }
    // Down the columns, all of a row at a time.
    sums.fill(0)
    for (let k = -whole; k <= whole; k++) for (let x = 0, i = row(k); x < width; x++) sums[x] += to[i + x]
    for (let y = 0; y < height; y++) {
      const here = y * width
      const before = row(y - whole - 1)
      const leaving = row(y - whole)
      const after = row(y + whole + 1)
      for (let x = 0; x < width; x++) {
        from[here + x] = (sums[x] + part * (to[before + x] + to[after + x])) * scale
        sums[x] += to[after + x] - to[leaving + x]
      }
    }
  }
  for (let i = 0; i < from.length; i++) rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = from[i]
}

/**
 * Composites a source image and mask image element into a transparent canvas data URL
 */
export async function compositeSourceWithMask(
  sourceImage: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  maskImage: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  options: CompositeOptions = {}
): Promise<string> {
  const width = sourceImage.width
  const height = sourceImage.height

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not obtain 2D canvas context')

  // Draw source image
  ctx.drawImage(sourceImage as CanvasImageSource, 0, 0, width, height)
  const sourceImageData = ctx.getImageData(0, 0, width, height)

  // Draw mask image on temporary canvas to get pixel data
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = width
  maskCanvas.height = height
  const maskCtx = maskCanvas.getContext('2d')
  if (!maskCtx) throw new Error('Could not obtain mask 2D context')

  maskCtx.drawImage(maskImage as CanvasImageSource, 0, 0, width, height)
  const maskImageData = maskCtx.getImageData(0, 0, width, height)
  if (options.feather && options.feather > 0) featherMask(maskImageData.data, width, height, options.feather)

  if (options.manualMask) {
    // Drawn without the blur so hand edits stay as crisp as the brush made them.
    const editCanvas = document.createElement('canvas')
    editCanvas.width = width
    editCanvas.height = height
    const editCtx = editCanvas.getContext('2d')
    if (!editCtx) throw new Error('Could not obtain manual mask 2D context')
    editCtx.drawImage(options.manualMask as CanvasImageSource, 0, 0, width, height)
    // The canvas readback is ours, so blend directly into it.
    blendManualEditsInto(maskImageData.data, editCtx.getImageData(0, 0, width, height).data)
    editCanvas.width = editCanvas.height = 0
  }

  // Apply mask
  const compositedRgba = applyMaskToImageData(
    sourceImageData.data,
    maskImageData.data,
    width,
    height,
    options
  )

  const outputImageData = new ImageData(compositedRgba, width, height)
  ctx.putImageData(outputImageData, 0, 0)

  const dataUrl = canvas.toDataURL('image/png')
  // WebKit (the desktop window) frees a canvas's bitmap only when the element is
  // collected, which lags far behind its few-KB wrapper: every mask-slider tick left
  // two full-HD bitmaps waiting. Releasing them here keeps that bounded.
  canvas.width = canvas.height = 0
  maskCanvas.width = maskCanvas.height = 0
  return dataUrl
}

export async function compositeFromDataUrls(
  sourceUrl: string,
  maskUrl: string,
  options: CompositeOptions = {},
  manualMaskUrl?: string | null
): Promise<string> {
  const loadImage = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = url
    })

  const [srcImg, maskImg, manualImg] = await Promise.all([
    loadImage(sourceUrl),
    loadImage(maskUrl),
    manualMaskUrl ? loadImage(manualMaskUrl) : Promise.resolve(null),
  ])
  return compositeSourceWithMask(srcImg, maskImg, { ...options, manualMask: manualImg })
}

/**
 * Applies hand-painted corrections to an RGBA mask. In the edit layer alpha is how much a
 * pixel was painted and red is the value painted (255 restore, 0 erase).
 */
export function applyManualEdits(maskRgba: Uint8ClampedArray, editRgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(maskRgba)
  blendManualEditsInto(out, editRgba)
  return out
}

function blendManualEditsInto(maskRgba: Uint8ClampedArray, editRgba: Uint8ClampedArray): void {
  for (let i = 0; i < maskRgba.length; i += 4) {
    const a = editRgba[i + 3]
    if (a === 0) continue
    const v = Math.round(maskRgba[i] * (1 - a / 255) + editRgba[i] * (a / 255))
    maskRgba[i] = maskRgba[i + 1] = maskRgba[i + 2] = v
    maskRgba[i + 3] = 255
  }
}
