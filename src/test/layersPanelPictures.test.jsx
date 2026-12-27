// The layers list shows what a layer looks like, and the kind's icon where there is nothing to show.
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
function pictures(changes) {
  const project = { ...createDefaultProject(), ...changes }
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
  act(() => root.render(h(LayersPanel, { project, selectedLayer: null, onSelectLayer: vi.fn(), onReorderLayers: vi.fn() })))
  return Object.fromEntries(
    [...node.querySelectorAll('[role="option"]')].map((row) => [row.querySelector('[title], .truncate').textContent, row.querySelector('[data-layer-picture]')])
  )
}

it('keeps the icon for text, Graphics and a speaker without a photo', () => {
  const rows = pictures({})
  for (const name of ['Headline text', 'Graphics', 'Left · Person 1']) {
    expect(rows[name].dataset.layerPicture, name).toBe('icon')
    expect(rows[name].querySelector('svg'), name).not.toBeNull()
  }
})

it('shows the background in its own colour or gradient', () => {
  const { background } = createDefaultProject()
  expect(pictures({}).Background.style.background).toBe('rgb(17, 24, 39)')
  act(() => root.unmount())
  node.remove()
  const gradient = { colors: ['#ff0000', '#0000ff'], angle: 90 }
  expect(pictures({ background: { ...background, type: 'gradient', gradient } }).Background.style.background).toContain('linear-gradient')
})

it('shows a logo', () => {
  const bug = { id: 'bug_a', name: 'Mark', imageUrl: 'data:image/png;base64,AAAA', x: 0, y: 0, width: 10, height: 10, rotation: 0, visible: true }
  const rows = pictures({ bugs: [bug], layerOrder: ['background', 'bug_a'] })
  expect(rows.Mark.querySelector('img').getAttribute('src')).toBe(bug.imageUrl)
})
