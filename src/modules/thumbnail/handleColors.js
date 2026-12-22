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
  // Without the stylesheet (tests) Fabric keeps its own.
  return Object.fromEntries(Object.entries(colors).filter(([, value]) => value))
}
