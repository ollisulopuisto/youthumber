// REPRO (Palette): Toolbar buttons must have focus-visible styling for keyboard users.
import { readFileSync } from 'node:fs'
import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { expectFocusRing } from './focusRing'
import Toolbar from '../components/ThumbnailEditor/Toolbar'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'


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
  vi.clearAllMocks()
})

describe('Toolbar keyboard accessibility', () => {
  it('all toolbar action buttons have focus-visible outline classes', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    const project = createDefaultProject('Test project')

    await act(async () => {
      root.render(
        h(Toolbar, {
          project,
          onUpdateProjectName: () => {},
          onSelectLayout: () => {},
          onApplyShowPreset: () => {},
          onOpenShows: () => {},
          onSaveProject: () => {},
          onUndo: () => {},
          onRedo: () => {},
          canUndo: true,
          canRedo: true,
          historyHead: 'root',
          historyTips: [{ id: 'root', label: 'Initial' }],
          onGotoHistory: () => {},
          onOpenProjects: () => {},
          onExport: () => {},
          exportSettings: { format: 'jpeg', resolution: 'hd' },
          onChangeExportSettings: () => {},
          onOpenShortcuts: () => {},
          onOpenWhatsNew: () => {},
          onOpenPalette: () => {},
          onSetSpeakerCount: () => {},
        })
      )
    })

    const buttons = Array.from(container.querySelectorAll('button'))
    expect(buttons.length).toBeGreaterThan(0)

    buttons.forEach(expectFocusRing)
  })

  it('focus outlines are inset for buttons inside a joined group, so they are not clipped', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    const project = createDefaultProject('Test project')

    await act(async () => {
      root.render(
        h(Toolbar, {
          project,
          onUpdateProjectName: () => {},
          onSelectLayout: () => {},
          onApplyShowPreset: () => {},
          onOpenShows: () => {},
          onSaveProject: () => {},
          onUndo: () => {},
          onRedo: () => {},
          canUndo: true,
          canRedo: true,
          historyHead: 'root',
          historyTips: [{ id: 'root', label: 'Initial' }],
          onGotoHistory: () => {},
          onOpenProjects: () => {},
          onExport: () => {},
          exportSettings: { format: 'jpeg', resolution: 'hd' },
          onChangeExportSettings: () => {},
          onOpenShortcuts: () => {},
          onOpenWhatsNew: () => {},
          onOpenPalette: () => {},
          onSetSpeakerCount: () => {},
        })
      )
    })

    const buttons = Array.from(container.querySelectorAll('button'))
    const clippedBy = (btn) => {
      for (let el = btn.parentElement; el && el !== container; el = el.parentElement) {
        if (el.className.split(/\s+/).includes('segmented')) return el
      }
      return null
    }
    const clipped = buttons.filter(clippedBy)
    expect(clipped.length).toBeGreaterThan(0) // the speaker-count group
    for (const btn of clipped) {
      expect(
        btn.className,
        `Button "${btn.textContent}" sits in a joined group; its outline is clipped unless inset`
      ).toMatch(/(^| )segment( |$)/)
    }
    const css = readFileSync('src/styles/index.css', 'utf8')
    expect(css).toMatch(/\.segment:focus-visible \{\s*outline-offset: -2px;/)
  })
})
