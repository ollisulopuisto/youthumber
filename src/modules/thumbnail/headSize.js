/**
 * Head-size matching: scales speaker layers so everyone's head is the same apparent
 * size on the canvas. A face is `{ cx, cy, height }` in source-image pixels (y down);
 * a transform's x,y is the centre of the full (uncropped) image, so cropping is moot.
 */

const ALPHA_ON = 24

/** Face height on the canvas, in pixels. */
export function apparentHeadHeight(face, transform) {
  return face.height * transform.scaleY
}

/** Where the face centre lands on the canvas, given the layer's scale, flip and rotation. */
export function headCenterOnCanvas(transform, imageSize, face) {
  let lx = (face.cx - imageSize.width / 2) * transform.scaleX
  const ly = (face.cy - imageSize.height / 2) * transform.scaleY
  if (transform.flipX) lx = -lx
  const a = ((transform.rotation || 0) * Math.PI) / 180
  return {
    x: transform.x + lx * Math.cos(a) - ly * Math.sin(a),
    y: transform.y + lx * Math.sin(a) + ly * Math.cos(a),
  }
}

/**
 * Entries are `{ id, transform, imageSize, face }` (face null = not measurable).
 * Returns `{ targetHeight, transforms }` where transforms maps id to `{ x, y, scaleX, scaleY }`;
 * each head keeps its place on the canvas and only its size changes. The target is the
 * average apparent height, or that of `referenceId`.
 */
export function matchHeadSizes(entries, { referenceId } = {}) {
  const measured = entries.filter((e) => e.face && e.face.height > 0)
  if (measured.length < 2) return { targetHeight: null, transforms: {} }

  const heights = measured.map((e) => apparentHeadHeight(e.face, e.transform))
  const reference = measured.find((e) => e.id === referenceId)
  const targetHeight = reference
    ? apparentHeadHeight(reference.face, reference.transform)
    : heights.reduce((a, b) => a + b, 0) / heights.length

  const transforms = {}
  measured.forEach((e, i) => {
    const k = targetHeight / heights[i]
    const anchor = headCenterOnCanvas(e.transform, e.imageSize, e.face)
    const scaled = { ...e.transform, scaleX: e.transform.scaleX * k, scaleY: e.transform.scaleY * k }
    const moved = headCenterOnCanvas({ ...scaled, x: 0, y: 0 }, e.imageSize, e.face)
    transforms[e.id] = {
      x: anchor.x - moved.x,
      y: anchor.y - moved.y,
      scaleX: scaled.scaleX,
      scaleY: scaled.scaleY,
    }
  })
  return { targetHeight, transforms }
}

/**
 * The face (normalised `{ x, y, width, height }`, y down) that overlaps the person's
 * cutout most; `alpha` is a coarse grid `{ cols, rows, data }` of the cutout's alpha.
 * null when no face touches the person.
 */
export function pickFace(faces, alpha) {
  let best = null
  let bestScore = 0
  for (const face of faces) {
    const c0 = Math.max(0, Math.floor(face.x * alpha.cols))
    const c1 = Math.min(alpha.cols, Math.ceil((face.x + face.width) * alpha.cols))
    const r0 = Math.max(0, Math.floor(face.y * alpha.rows))
    const r1 = Math.min(alpha.rows, Math.ceil((face.y + face.height) * alpha.rows))
    let on = 0
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) if (alpha.data[r * alpha.cols + c] > ALPHA_ON) on++
    }
    if (on > bestScore) {
      best = face
      bestScore = on
    }
  }
  return best
}

/** A normalised face box as `{ cx, cy, height }` in source-image pixels. */
export function faceToPixels(face, imageSize) {
  return {
    cx: (face.x + face.width / 2) * imageSize.width,
    cy: (face.y + face.height / 2) * imageSize.height,
    height: face.height * imageSize.height,
  }
}

/**
 * Whether the speakers `ids` still look the way they did when `before` was measured:
 * same photo, cutout and framing. Face detection is slow, and a match worked out from
 * an old snapshot must not overwrite what the user did meanwhile.
 */
export function measurementsStillValid(before, now, ids) {
  if (ids.some((id) => !now.speakers.some((s) => s.id === id && s.sourceImageUrl && s.visible !== false))) return false
  // A newly visible speaker also changes the group average; don't match the old group.
  if (now.speakers.filter((s) => s.sourceImageUrl && s.visible !== false).length !== ids.length) return false
  return ids.every((id) => {
    const a = before.speakers.find((s) => s.id === id)
    const b = now.speakers.find((s) => s.id === id)
    if (!a || !b) return false
    if (a.sourceImageUrl !== b.sourceImageUrl || a.cutoutUrl !== b.cutoutUrl) return false
    const keys = new Set([...Object.keys(a.transform), ...Object.keys(b.transform)])
    return [...keys].every((k) => (a.transform[k] ?? null) === (b.transform[k] ?? null))
  })
}
