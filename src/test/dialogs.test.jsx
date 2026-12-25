// Every dialog says aria-modal: focus must stay in it. Tab used to walk out of five of them, into
// the editor behind, where keys then changed the picture.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { act, createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ElementPickerModal from '../components/ThumbnailEditor/ElementPickerModal'
import MaskBrushModal from '../components/ThumbnailEditor/MaskBrushModal'
import ProjectGalleryModal from '../components/ThumbnailEditor/ProjectGalleryModal'
import ShortcutsModal from '../components/ThumbnailEditor/ShortcutsModal'
import ShowPresetModal from '../components/ThumbnailEditor/ShowPresetModal'
import VideoScanModal from '../components/ThumbnailEditor/VideoScanModal'
import { useDialog } from '../hooks/useDialog'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root
let node
let outside
afterEach(() => {
  act(() => root?.unmount())
  node?.remove()
  outside?.remove()
  root = null
})

async function show(Dialog, props) {
  outside = document.createElement('button')
  document.body.append(outside)
  outside.focus()
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
  await act(async () => root.render(h(Dialog, props)))
}
const press = (key, more = {}) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })
  act(() => void window.dispatchEvent(event))
  return event
}
const dialog = () => node.querySelector('[aria-modal="true"]')

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const onClose = () => {}
const DIALOGS = {
  ElementPickerModal: [ElementPickerModal, { onPick: onClose, onClose }],
  MaskBrushModal: [MaskBrushModal, { speaker: { id: 's', name: 'A', image: { sourceImageUrl: PNG } }, onApply: onClose, onClose }],
  ProjectGalleryModal: [ProjectGalleryModal, { currentProjectId: 'p', onLoadProject: onClose, onClose }],
  ShortcutsModal: [ShortcutsModal, { onClose }],
  ShowPresetModal: [ShowPresetModal, { currentProject: {}, onApplyShow: onClose, onClose }],
  VideoScanModal: [VideoScanModal, { project: { speakers: [{ id: 's', name: 'A' }] }, targetSpeakerId: 's', scan: null, onClose }],
}

describe.each(Object.entries(DIALOGS))('%s', (_name, [Dialog, props]) => {
  it('keeps Tab inside, both ways', async () => {
    await show(Dialog, props)
    const seen = new Set()
    for (let i = 0; i < 200; i++) {
      expect(press('Tab').defaultPrevented).toBe(true)
      expect(dialog().contains(document.activeElement)).toBe(true)
      if (seen.has(document.activeElement)) break
      seen.add(document.activeElement)
    }
    const last = document.activeElement
    press('Tab')
    press('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('takes focus back from the page behind', async () => {
    await show(Dialog, props)
    outside.focus()
    press('Tab')
    expect(dialog().contains(document.activeElement)).toBe(true)
  })
})

describe('useDialog', () => {
  function Plain({ onClose: close, onKey }) {
    const { dialogRef, firstRef } = useDialog(close, onKey)
    const [text, setText] = useState('')
    return h('div', { ref: dialogRef, 'aria-modal': 'true' }, [
      h('button', { key: 'off', disabled: true }),
      h('input', { key: 'text', value: text, onChange: (e) => setText(e.target.value) }),
      h('button', { key: 'first', ref: firstRef }),
      h('button', { key: 'skip', tabIndex: -1 }),
    ])
  }

  it('starts at the chosen control and leaves out what cannot have focus', async () => {
    await show(Plain, { onClose })
    const [, first] = node.querySelectorAll('button')
    expect(document.activeElement).toBe(first)
    press('Tab')
    expect(document.activeElement).toBe(node.querySelector('input'))
    press('Tab')
    expect(document.activeElement).toBe(first)
  })

  it('does not take focus again when the page renders a new onClose', async () => {
    await show(Plain, { onClose: () => {} })
    node.querySelector('input').focus()
    const later = vi.fn()
    await act(async () => root.render(h(Plain, { onClose: later })))
    expect(document.activeElement).toBe(node.querySelector('input'))
    press('Escape')
    expect(later).toHaveBeenCalledOnce()
  })

  it('lets the dialog take a key first', async () => {
    const close = vi.fn()
    await show(Plain, { onClose: close, onKey: (e) => e.key === 'Escape' })
    expect(press('Escape').defaultPrevented).toBe(true)
    expect(close).not.toHaveBeenCalled()
  })
})

it('is what every modal dialog uses', () => {
  const folder = resolve(__dirname, '../components/ThumbnailEditor')
  const without = readdirSync(folder).filter((name) => {
    const code = readFileSync(join(folder, name), 'utf8')
    return code.includes('aria-modal') && !code.includes('useDialog(')
  })
  // The palette is one text field; Tab closes it.
  expect(without).toEqual(['CommandPalette.jsx'])
})
