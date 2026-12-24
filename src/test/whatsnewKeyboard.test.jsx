// REPRO (Palette): WhatsNewModal must support Escape key dismissal and focus management.
import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { vi, describe, it, expect, afterEach } from 'vitest'
import WhatsNewModal from '../components/ThumbnailEditor/WhatsNewModal'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container, root
afterEach(() => {
  if (root) {
    act(() => root.unmount())
    root = null
  }
  if (container) {
    container.remove()
    container = null
  }
})

async function setup() {
  const opener = document.createElement('button')
  opener.textContent = "What's new"
  document.body.appendChild(opener)
  opener.focus()

  const props = {
    version: '26.11.0.0',
    entries: [
      {
        version: '26.11.0.0',
        date: '2026-11-06',
        groups: [
          { kind: 'Added', items: ['**Fit inside**: shrinks a text. From [OpenDesign](https://github.com/clawnify/OpenDesign).'] },
          { kind: 'Removed', items: ['The library `@imgly/background-removal`.'] },
        ],
      },
    ],
    onClose: vi.fn(),
  }
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(h(WhatsNewModal, props)))
  const closeBtn = container.querySelector('button[aria-label="Close"]')
  return { props, opener, closeBtn, container }
}

describe('WhatsNewModal keyboard accessibility', () => {
  it('focuses the close button upon opening', async () => {
    const { closeBtn } = await setup()
    expect(closeBtn).toBeTruthy()
    expect(document.activeElement).toBe(closeBtn)
  })

  it('shows headings, links and code, not their Markdown', async () => {
    const { container } = await setup()
    expect([...container.querySelectorAll('h4')].map((e) => e.textContent)).toEqual(['Added', 'Removed'])
    expect([...container.querySelectorAll('li')].map((e) => e.textContent)).toEqual([
      'Fit inside: shrinks a text. From OpenDesign.',
      'The library @imgly/background-removal.',
    ])
    const link = container.querySelector('a')
    expect(link.href).toBe('https://github.com/clawnify/OpenDesign')
    // The app opens such a link in the browser; without this it would replace the editor.
    expect(link.target).toBe('_blank')
  })

  it('moves with Tab from the close button to the links and back', async () => {
    const { closeBtn, container } = await setup()
    const tab = (shiftKey) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey })))
    tab(false)
    expect(document.activeElement).toBe(container.querySelector('a'))
    tab(true)
    expect(document.activeElement).toBe(closeBtn)
  })

  it('dismisses via Escape key', async () => {
    const { props } = await setup()
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(props.onClose).toHaveBeenCalled()
  })

  it('restores focus to opener upon closing/unmounting', async () => {
    const { opener } = await setup()
    act(() => {
      root.unmount()
      root = null
    })
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })
})
