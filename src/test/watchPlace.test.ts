import { afterEach, expect, it, vi } from 'vitest'
import { watchPlace } from '../modules/thumbnail/watchPlace'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

// The toolbar's second row can take one line or two. A taller one pushes the picture down
// without changing its size, and the selection bar stayed where the object had been.
it('tells when something above the element pushes it, and stops when asked', () => {
  const observed: Element[] = []
  let changed = () => {}
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { changed = callback }
    observe(element: Element) { observed.push(element) }
    disconnect = disconnect
  })
  document.body.innerHTML = '<header></header><main><section><div id="picture"></div></section></main>'
  const onMove = vi.fn()
  const stop = watchPlace(document.getElementById('picture')!, onMove)
  // <main> gives up the height the header takes, so watching it is enough.
  expect(observed).toContain(document.querySelector('main'))
  changed()
  expect(onMove).toHaveBeenCalledTimes(1)
  stop()
  expect(disconnect).toHaveBeenCalled()
})
