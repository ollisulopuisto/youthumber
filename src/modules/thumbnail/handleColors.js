/**
 * The colours of a selected object's outline and handles, from the --handle-* tokens
 * (styles/content-tokens.css). Fabric paints on a canvas and needs plain values, so they are
 * read from the page; an appearancechange event says when to read them again.
 */
export function handleColors() {
  const style = getComputedStyle(document.documentElement)
  const token = (name) => style.getPropertyValue(name).trim()
  const colors = {
    borderColor: token('--handle-line'),
    cornerColor: token('--handle-fill'),
    cornerStrokeColor: token('--handle-edge'),
  }
  if (colors.cornerStrokeColor) colors.strokeBorders = strokeWithHalo(colors.cornerStrokeColor)
  // Without the stylesheet (tests) Fabric keeps its own.
  return Object.fromEntries(Object.entries(colors).filter(([, value]) => value))
}

/** Fabric's outline drawn over a wider dark one, so that it shows on a white photo too. */
function strokeWithHalo(halo) {
  return (ctx, size) => {
    const box = [-size.x / 2, -size.y / 2, size.x, size.y]
    ctx.save()
    ctx.strokeStyle = halo
    ctx.lineWidth += 2
    ctx.strokeRect(...box)
    ctx.restore()
    ctx.strokeRect(...box)
  }
}
