// The font list used to sit open at full length and push everything else off the panel. It now
// shows the current font on one line and opens a short scrolling list on request.
import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { describe, it, expect, afterEach, vi } from 'vitest'
import FontPicker from '../components/ThumbnailEditor/FontPicker'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container, root
afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = container = null
})

function mount(props = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  const onChange = vi.fn()
  act(() => root.render(h(FontPicker, { fontFamily: 'Montserrat', fontWeight: '700', onChange, ...props })))
  return onChange
}
const trigger = () => container.querySelector('button[aria-haspopup="listbox"]')
const options = () => container.querySelectorAll('button[role="option"]')
const press = (key) =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })

describe('compact font picker', () => {
  it('starts closed, showing only the current font', () => {
    mount()
    expect(options().length).toBe(0)
    expect(trigger().textContent).toContain('Montserrat')
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('opens a list that is short and scrolls', () => {
    mount()
    act(() => trigger().click())
    expect(options().length).toBeGreaterThan(5)
    const list = container.querySelector('[role="listbox"]')
    expect(list.className).toMatch(/max-h-/)
    expect(list.className).toMatch(/overflow-y-auto/)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
  })

  it('picking a font changes it and closes the list', () => {
    const onChange = mount()
    act(() => trigger().click())
    const other = [...options()].find((o) => !o.textContent.includes('Montserrat'))
    act(() => other.click())
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ fontFamily: other.textContent }))
    expect(options().length).toBe(0)
  })

  it('closes on Escape without anything else reacting', () => {
    mount()
    act(() => trigger().click())
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      container.querySelector('[role="listbox"]').dispatchEvent(event)
    })
    expect(options().length).toBe(0)
    expect(event.defaultPrevented).toBe(true)
  })

  it('closes when the user clicks elsewhere', () => {
    mount()
    act(() => trigger().click())
    act(() => {
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    })
    expect(options().length).toBe(0)
  })

  it('keeps the weight buttons visible while the list is closed', () => {
    mount()
    expect(container.querySelector('[role="group"][aria-label="Font weight"]')).not.toBeNull()
  })

  it('marks the current font as selected in the list', () => {
    mount()
    act(() => trigger().click())
    const selected = [...options()].filter((o) => o.getAttribute('aria-selected') === 'true')
    expect(selected.map((o) => o.textContent)).toEqual(['Montserrat'])
  })
})
