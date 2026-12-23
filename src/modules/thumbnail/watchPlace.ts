/**
 * Calls `onMove` when `element` may have moved on the page without changing size: something
 * beside it grew or shrank, which changes the size of a box around it. Returns the stop.
 * Scrolling and a resized window have their own events.
 */
export function watchPlace(element: Element, onMove: () => void): () => void {
  const observer = new ResizeObserver(() => onMove())
  for (let box = element.parentElement; box; box = box.parentElement) observer.observe(box)
  return () => observer.disconnect()
}
