// Renaming a layer: double-click its name or press F2; Enter or leaving the field keeps
// the name, Escape cancels, an empty name restores the default.
import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { vi, describe, it, expect, afterEach } from 'vitest'
import LayersPanel from '../components/ThumbnailEditor/LayersPanel'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const baseProject = {
  speakers: [],
  layerOrder: ['background', 'text'],
  text: { visible: true },
  decor: { visible: true },
  stickers: [],
  textLayers: [],
  bugs: [],
}

let container, root
afterEach(() => act(() => root.unmount()))

async function setup(project = baseProject) {
  const props = {
    project,
    selectedLayer: null,
    onSelectLayer: vi.fn(),
    onReorderLayers: vi.fn(),
    onToggleVisibility: vi.fn(),
    onAddElement: vi.fn(),
    onAddText: vi.fn(),
    onAddBug: vi.fn(),
    onRenameLayer: vi.fn(),
  }
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(h(LayersPanel, props)))
  return props
}

const nameOf = (text) => [...container.querySelectorAll('span')].find((s) => s.textContent === text)
const rowOf = (text) => nameOf(text).closest('[role="option"]')
const input = () => container.querySelector('input[type="text"]')

const doubleClick = (el) =>
  act(() => {
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  })
const key = (el, k) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
  })
function type(el, value) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('LayersPanel renaming', () => {
  it('shows the custom name instead of the default', async () => {
    await setup({ ...baseProject, layerNames: { text: 'Main hook' } })
    expect(nameOf('Main hook')).toBeTruthy()
    expect(nameOf('Headline text')).toBeUndefined()
  })

  it('uses the custom name in button labels', async () => {
    await setup({ ...baseProject, layerNames: { text: 'Main hook' } })
    expect(container.querySelector('[aria-label="Hide Main hook"]')).toBeTruthy()
  })

  it('double-clicking the name opens an input holding the current name', async () => {
    await setup()
    await doubleClick(nameOf('Headline text'))
    expect(input().value).toBe('Headline text')
  })

  it('F2 on a focused row opens the input too', async () => {
    await setup()
    await key(rowOf('Headline text'), 'F2')
    expect(input()).toBeTruthy()
  })

  it('Enter keeps the new name', async () => {
    const props = await setup()
    await doubleClick(nameOf('Headline text'))
    type(input(), 'Main hook')
    await key(input(), 'Enter')
    expect(props.onRenameLayer).toHaveBeenCalledWith('text', 'Main hook')
    expect(input()).toBeNull()
  })

  it('leaving the field keeps the new name', async () => {
    const props = await setup()
    await doubleClick(nameOf('Headline text'))
    type(input(), 'Main hook')
    await act(async () => input().blur())
    expect(props.onRenameLayer).toHaveBeenCalledWith('text', 'Main hook')
  })

  it('Escape cancels without renaming', async () => {
    const props = await setup()
    await doubleClick(nameOf('Headline text'))
    type(input(), 'Main hook')
    await key(input(), 'Escape')
    expect(props.onRenameLayer).not.toHaveBeenCalled()
    expect(input()).toBeNull()
    expect(nameOf('Headline text')).toBeTruthy()
  })

  it('an emptied field restores the default name', async () => {
    const props = await setup({ ...baseProject, layerNames: { text: 'Main hook' } })
    await doubleClick(nameOf('Main hook'))
    type(input(), '')
    await key(input(), 'Enter')
    expect(props.onRenameLayer).toHaveBeenCalledWith('text', '')
  })

  it('an unchanged name is not reported', async () => {
    const props = await setup()
    await doubleClick(nameOf('Headline text'))
    await key(input(), 'Enter')
    expect(props.onRenameLayer).not.toHaveBeenCalled()
  })

  it('typing in the field does not select or move the layer', async () => {
    const props = await setup()
    await doubleClick(nameOf('Headline text'))
    props.onSelectLayer.mockClear()
    await key(input(), 'Enter')
    expect(props.onReorderLayers).not.toHaveBeenCalled()
  })

  describe('speaker layers', () => {
    const speakerProject = {
      ...baseProject,
      speakers: [{ id: 's1', name: 'Host', visible: true }],
      layerOrder: ['background', 's1', 'text'],
    }

    it('edit the speaker name, the same one the card shows, not a second label', async () => {
      const props = await setup(speakerProject)
      await doubleClick(nameOf('Centre · Host') ?? nameOf('Left · Host') ?? nameOf('Solo · Host'))
      expect(input().value).toBe('Host')
      type(input(), 'Olli')
      await key(input(), 'Enter')
      expect(props.onRenameLayer).toHaveBeenCalledWith('s1', 'Olli')
    })

    it('can empty the speaker name', async () => {
      const props = await setup(speakerProject)
      await doubleClick(nameOf('Centre · Host') ?? nameOf('Left · Host') ?? nameOf('Solo · Host'))
      type(input(), '')
      await key(input(), 'Enter')
      expect(props.onRenameLayer).toHaveBeenCalledWith('s1', '')
    })
  })
})
