// The Layers panel's arrows follow the same rule as the Bring forward and Send backward commands.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import LayersPanel from '../components/ThumbnailEditor/LayersPanel'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root
let node
afterEach(() => {
  act(() => root?.unmount())
  node?.remove()
})

function show(project) {
  const onReorderLayers = vi.fn()
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
  act(() => root.render(h(LayersPanel, { project, selectedLayer: null, onSelectLayer: () => {}, onReorderLayers })))
  return onReorderLayers
}
const button = (label) => node.querySelector(`button[aria-label="${label}"]`)

it('never puts a layer below the background, which is drawn under everything', () => {
  const project = createDefaultProject()
  show(project)
  // Graphics is the lowest layer above the background.
  expect(button('Move Graphics down').disabled).toBe(true)
  expect(button('Move Background up').disabled).toBe(true)
  expect(button('Move Background down').disabled).toBe(true)
})

it('swaps a layer with its neighbour', () => {
  const project = { ...createDefaultProject(), layerOrder: ['background', 'decor', 'text'], speakers: [] }
  const onReorderLayers = show(project)
  act(() => button('Move Graphics up').click())
  expect(onReorderLayers).toHaveBeenCalledWith(['background', 'text', 'decor'])
})
