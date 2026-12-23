// Selkeä, "Controls beside the content", "A budget for marks on the content" and "Depth": the
// controls are a level of their own with soft buttons, the picture's marks are white in both
// themes, and an ordinary row is quiet until it is pointed at or selected.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LayersPanel from '../components/ThumbnailEditor/LayersPanel'
import { handleColors } from '../modules/thumbnail/handleColors'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const read = (path) => readFileSync(join(__dirname, '..', path), 'utf8')
// What is always on screen beside the picture; dialogs keep outlined buttons.
const BESIDE = ['Toolbar', 'LayersPanel', 'PropertiesPanel', 'SpeakerSlotsPanel', 'BugPanel', 'DecorPanel', 'StickerPanel', 'TexturePicker', 'MattingModelBanner']
const beside = BESIDE.map((name) => ({ name, text: read(`components/ThumbnailEditor/${name}.jsx`) }))
const withMatch = (re) => beside.filter(({ text }) => re.test(text)).map(({ name }) => name)

describe('controls beside the content', () => {
  it('has soft buttons there, none with an outline', () => {
    expect(withMatch(/border-line-strong(?! rounded-md)[^\n]*(?:button|hover:bg)|hover:bg-surface-hover[^'"`\n]*border-line-strong/)).toEqual([])
    expect(withMatch(/bg-surface-panel/)).toEqual([])
    expect(beside.filter(({ text }) => text.includes('button-soft')).length).toBeGreaterThan(6)
  })
  it('puts the controls on one level and the picture on another', () => {
    const app = read('App.jsx')
    expect(app.match(/ref=\{canvasAreaRef\} className="[^"]*/)[0]).toMatch(/bg-surface-panel/)
    expect(app.match(/controls-sm min-w-0[^"]*/)[0]).toMatch(/bg-surface-raised/)
    expect(read('components/ThumbnailEditor/Toolbar.jsx').match(/<header className="[^"]*/)[0]).toMatch(/bg-surface-raised/)
  })
  it('joins the buttons that are a choice of one, with one look for all', () => {
    expect(withMatch(/bg-surface-active ring-1/)).toEqual([])
  })
  it('keeps the accent for Export and the selection', () => {
    expect(withMatch(/bg-accent-fill/)).toEqual(['Toolbar'])
    expect(withMatch(/accent-accent/)).toEqual([])
  })
})

describe('depth', () => {
  it('has no shadow on the bar that acts on the selected object', () => {
    expect(read('components/ThumbnailEditor/SelectionActionBar.jsx')).not.toMatch(/shadow-raised/)
  })
})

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
  it('says what a layer is with an icon, not a letter', () => {
    render(createDefaultProject('T', 2), null)
    for (const row of rows()) {
      expect(row.querySelector('svg')).not.toBeNull()
      expect(row.textContent).not.toMatch(/^[A-Z0-9](?=[A-Z])/)
    }
  })
})
