// The palette closes with the key the shortcut registry gives it, not a hand-written ⌘K.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CommandPalette from '../components/ThumbnailEditor/CommandPalette'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'
import { getShortcut, isMacPlatform } from '../modules/shortcuts/shortcuts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, node, original
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  original = getShortcut('palette').bindings
})
afterEach(() => {
  getShortcut('palette').bindings = original
  act(() => root?.unmount())
  node?.remove()
  vi.restoreAllMocks()
})

it('closes on whatever binding the registry holds for the palette', () => {
  getShortcut('palette').bindings = [{ mod: true, key: 'j' }]
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
  const onClose = vi.fn()
  act(() =>
    root.render(
      h(CommandPalette, {
        layerId: null,
        project: createDefaultProject('Palette', 2),
        isEnabled: () => true,
        onRun: vi.fn(),
        onClose,
      })
    )
  )
  const input = document.querySelector('[role="combobox"]')
  const mac = isMacPlatform()
  const press = (k) =>
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: k, metaKey: mac, ctrlKey: !mac })
      )
    })
  press('k')
  expect(onClose).not.toHaveBeenCalled()
  press('j')
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('runs the Nth result with the registry binding for that row, not a hard-coded Option+digit', () => {
  const row2 = getShortcut('paletteRow2')
  const originalRow2 = row2.bindings
  row2.bindings = [{ alt: true, key: 'j', code: 'KeyJ' }]
  try {
    node = document.createElement('div')
    document.body.append(node)
    root = createRoot(node)
    const onRun = vi.fn()
    act(() =>
      root.render(
        h(CommandPalette, {
          layerId: null,
          project: createDefaultProject('Palette', 2),
          isEnabled: () => true,
          onRun,
          onClose: vi.fn(),
        })
      )
    )
    const input = document.querySelector('[role="combobox"]')
    const press = (init) =>
      act(() => {
        input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, altKey: true, ...init }))
      })
    press({ key: '@', code: 'Digit2' })
    expect(onRun).not.toHaveBeenCalled()
    press({ key: '∆', code: 'KeyJ' })
    expect(onRun).toHaveBeenCalledTimes(1)
  } finally {
    row2.bindings = originalRow2
  }
})
