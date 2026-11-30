import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CommandPalette from '../components/ThumbnailEditor/CommandPalette'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, node
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  act(() => root?.unmount())
  node?.remove()
  vi.restoreAllMocks()
})
function mount(isEnabled = () => true) {
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
  const onRun = vi.fn(), onClose = vi.fn()
  act(() => root.render(h(CommandPalette, {
    layerId: null, project: createDefaultProject('Palette', 2), isEnabled, onRun, onClose,
  })))
  return { onRun, onClose, input: document.querySelector('[role="combobox"]') }
}
const options = () => [...document.querySelectorAll('[role="option"]')]
function key(target, init) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  act(() => target.dispatchEvent(event))
  return event
}
function type(input, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
it('consumes physical Option2 before the search field, and runs the second visible command', () => {
  const { input, onRun } = mount()
  const secondLabel = options()[1].querySelector('span').textContent
  const event = key(input, { key: '@', code: 'Digit2', altKey: true })
  expect(event.defaultPrevented).toBe(true)
  expect(onRun.mock.calls[0][0].label).toBe(secondLabel)
  expect(input.value).toBe('')
})
it('numbers the filtered results, not the original command positions', () => {
  const { input, onRun } = mount()
  type(input, 'project')
  expect(options().length).toBeGreaterThan(1)
  const secondLabel = options()[1].querySelector('span').textContent
  key(input, { key: '@', code: 'Digit2', altKey: true })
  expect(onRun.mock.calls[0][0].label).toBe(secondLabel)
  expect(input.value).toBe('project')
})
it('keeps disabled rows in the numbered order without running or skipping them', () => {
  const first = mount()
  const secondLabel = options()[1].querySelector('span').textContent
  act(() => root.unmount()); root = null; node.remove()
  const { input, onRun, onClose } = mount(c => c.label !== secondLabel)
  expect(key(input, { key: '@', code: 'Digit2', altKey: true }).defaultPrevented).toBe(true)
  expect(onRun).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
  expect(first.onRun).not.toHaveBeenCalled()
})
it('consumes out-of-range and repeated Option digits without changing query or rerunning commands', () => {
  const { input, onRun } = mount()
  type(input, 'zzzz-no-match')
  expect(key(input, { key: ']', code: 'Digit9', altKey: true }).defaultPrevented).toBe(true)
  expect(onRun).not.toHaveBeenCalled()
  type(input, '')
  expect(key(input, { key: '@', code: 'Digit2', altKey: true, repeat: true }).defaultPrevented).toBe(true)
  expect(onRun).not.toHaveBeenCalled()
})
it('leaves typing, other modifier chords, and composition alone', () => {
  const { input, onRun } = mount()
  for (const extra of [
    { key: '2', code: 'Digit2' },
    { key: '@', code: 'Digit2', altKey: true, ctrlKey: true },
    { key: '@', code: 'Digit2', altKey: true, metaKey: true },
    { key: '@', code: 'Digit2', altKey: true, shiftKey: true },
    { key: '@', code: 'Digit2', altKey: true, isComposing: true },
  ]) expect(key(input, extra).defaultPrevented).toBe(false)
  expect(onRun).not.toHaveBeenCalled()
})
it('shows an outlined Enter badge then Option2 through Option9, while retaining arrow/Enter behavior', () => {
  const { input, onRun } = mount()
  expect(options()[0].querySelector('[data-palette-row-key]').textContent).toBe('Enter')
  expect(options()[1].querySelector('[data-palette-row-key]').textContent).toBe('⌥2')
  expect(options()[8].querySelector('[data-palette-row-key]').textContent).toBe('⌥9')
  expect(options()[9]?.querySelector('[data-palette-row-key]') ?? null).toBeNull()
  key(input, { key: 'ArrowDown' })
  key(input, { key: 'Enter' })
  expect(onRun.mock.calls[0][0].label).toBe(options()[1].querySelector('span').textContent)
})
it('shadows Finnish Option8/9 only in the palette and never invokes an editor key listener', () => {
  const { input, onRun } = mount()
  const page = vi.fn()
  window.addEventListener('keydown', page)
  key(input, { key: '[', code: 'Digit8', altKey: true })
  key(input, { key: ']', code: 'Digit9', altKey: true })
  expect(onRun).toHaveBeenCalledTimes(2)
  expect(page).not.toHaveBeenCalled()
  window.removeEventListener('keydown', page)
  expect(key(document.body, { key: '[', code: 'Digit8', altKey: true }).defaultPrevented).toBe(false)
})
