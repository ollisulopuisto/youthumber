// Selkeä, Messages: a toast says what happened and offers Undo; nothing asks first when it can
// be brought back, and nothing uses the browser's own alert or confirm.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Toasts from '../components/Toasts'
import { clearToasts, showToast } from '../services/toasts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container, root

beforeEach(() => {
  vi.useFakeTimers()
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => root.render(h(Toasts)))
})
afterEach(() => {
  act(() => clearToasts())
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

const text = () => container.textContent
const button = (name) =>
  [...container.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)
const wait = (ms) => act(() => vi.advanceTimersByTime(ms))

it('shows a message politely and takes it away after a while', () => {
  act(() => showToast('Exported to thumb.jpg'))
  expect(container.querySelector('[role="status"]').textContent).toContain('Exported to thumb.jpg')
  wait(15000)
  expect(text()).not.toContain('Exported')
})

it('keeps an error until it is closed', () => {
  act(() => showToast('Could not save the project', { kind: 'error' }))
  wait(60000)
  expect(container.querySelector('[role="alert"]').textContent).toContain('Could not save the project')
  act(() => button('Close message').click())
  expect(text()).not.toContain('Could not save')
})

it('runs Undo once and closes', () => {
  const undo = vi.fn()
  act(() => showToast('Deleted “Episode 1”', { action: { label: 'Undo', run: undo } }))
  act(() => button('Undo').click())
  expect(undo).toHaveBeenCalledOnce()
  expect(text()).not.toContain('Deleted')
})

it('stays while the pointer or the focus is on it', () => {
  act(() => showToast('Deleted “Episode 1”', { action: { label: 'Undo', run: () => {} } }))
  act(() => button('Undo').focus())
  wait(60000)
  expect(text()).toContain('Deleted')
  act(() => button('Undo').blur())
  wait(15000)
  expect(text()).not.toContain('Deleted')
})

it('shows the same message once, and three at most', () => {
  for (const message of ['One', 'Two', 'Two', 'Three', 'Four']) act(() => showToast(message))
  expect(text()).not.toContain('One')
  expect(text().match(/Two/g)).toHaveLength(1)
  for (const message of ['Three', 'Four']) expect(text()).toContain(message)
})

it('puts a message of the same kind in the place of the one before, and starts its time over', () => {
  act(() => showToast('Undid: one', { key: 'step' }))
  act(() => showToast('Exported'))
  wait(7000)
  act(() => showToast('Undid: two', { key: 'step' }))
  expect(text()).toMatch(/^Undid: two.*Exported/)
  expect(text()).not.toContain('one')
  wait(7000)
  expect(text()).toBe('Undid: two')
})
