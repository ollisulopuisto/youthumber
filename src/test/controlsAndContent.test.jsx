// Selkeä, "A budget for marks on the content": the picture's marks are white in both themes, and
// an ordinary row is quiet until it is pointed at or selected. How the controls look beside the
// picture is measured in browser-tests/looks.spec.js.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LayersPanel from '../components/ThumbnailEditor/LayersPanel'
import { handleColors } from '../modules/thumbnail/handleColors'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const read = (path) => readFileSync(join('src', path), 'utf8')
describe('marks on the picture', () => {
  it('are white with a dark edge, never the accent', () => {
    const tokens = read('styles/content-tokens.css')
    expect(tokens).toMatch(/--handle-line: var\(--on-image-line\)/)
    expect(tokens).toMatch(/--handle-fill: var\(--on-image-line\)/)
    expect(tokens).toMatch(/--handle-edge: var\(--on-image-halo\)/)
  })
  it('draw the outline twice, so it shows on a white photo too', () => {
    const drawn = []
    const ctx = { lineWidth: 1, strokeStyle: 'white', save() { this.kept = [this.lineWidth, this.strokeStyle] }, restore() { [this.lineWidth, this.strokeStyle] = this.kept }, strokeRect() { drawn.push([this.strokeStyle, this.lineWidth]) } }
    document.documentElement.style.setProperty('--handle-edge', 'black')
    handleColors().strokeBorders(ctx, { x: 10, y: 10 })
    document.documentElement.style.removeProperty('--handle-edge')
    expect(drawn).toEqual([['black', 3], ['white', 1]])
  })
})

describe('marks on a layer', () => {
  let container, root
  beforeEach(() => {
    container = document.body.appendChild(document.createElement('div'))
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })
  const render = (project, selectedLayer) =>
    act(() => root.render(h(LayersPanel, { project, selectedLayer, onSelectLayer: vi.fn(), onReorderLayers: vi.fn(), onToggleVisibility: vi.fn(), onDeleteLayer: vi.fn() })))
  const rows = () => [...container.querySelectorAll('[role="option"]')]
  const atRest = (row) => [...row.querySelectorAll('button')].filter((b) => !/(^| )opacity-0( |$)/.test(b.className))

  it('shows an ordinary layer without buttons until it is pointed at, focused or selected', () => {
    render(createDefaultProject('T', 2), 'text')
    const [text, ...others] = rows()
    expect(atRest(text).length).toBeGreaterThan(1)
    for (const row of others) {
      expect(atRest(row)).toEqual([])
      for (const b of row.querySelectorAll('button')) {
        expect(b.className).toMatch(/group-hover:opacity-100/)
        expect(b.className).toMatch(/group-focus-within:opacity-100/)
      }
    }
  })
  it('always shows that a layer is hidden', () => {
    const project = createDefaultProject('T', 2)
    project.text = { ...project.text, visible: false }
    render(project, null)
    expect(atRest(rows()[0]).map((b) => b.getAttribute('aria-label'))).toEqual(['Show Headline text'])
  })
  it('says what a layer is with an icon or a picture, not a letter', () => {
    render(createDefaultProject('T', 2), null)
    for (const row of rows()) {
      expect(row.querySelector('svg, [data-layer-picture="picture"]')).not.toBeNull()
      expect(row.textContent).not.toMatch(/^[A-Z0-9](?=[A-Z])/)
    }
  })
})
