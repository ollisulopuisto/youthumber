// Selkeä, Commands: every command has a hint and an icon, its name is written once, and every
// button that runs it says the name, the key and the hint. A button's words are in Title Case
// on a Mac and in sentence case elsewhere.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ICON_NAMES } from '../components/iconPaths'
import CommandPalette from '../components/ThumbnailEditor/CommandPalette'
import { COMMANDS, commandTooltip, searchCommands } from '../modules/commands/commands'
import { commandProps } from '../modules/commands/commandProps'
import { buttonText } from '../modules/commands/buttonText'
import { SHORTCUTS } from '../modules/shortcuts/shortcuts'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

const listed = COMMANDS.filter((c) => c.scope !== 'key')

describe('command records', () => {
  it('has a one-sentence hint that says more than the name', () => {
    for (const { id, label, hint } of COMMANDS) {
      expect(hint, id).toMatch(/^[A-Z].{10,95}[^.!…]$/)
      expect(hint.toLowerCase(), id).not.toBe(label.toLowerCase())
    }
  })

  it('has an icon that exists, and no two listed commands look the same', () => {
    for (const { id, icon } of COMMANDS) expect(ICON_NAMES, id).toContain(icon)
    const icons = listed.map((c) => c.icon)
    expect(icons.filter((icon, i) => icons.indexOf(icon) !== i)).toEqual([])
  })

  it('has the same name in the shortcuts list', () => {
    for (const shortcut of SHORTCUTS.filter((s) => !s.scope)) {
      expect(shortcut.label).toBe(COMMANDS.find((c) => c.shortcutId === shortcut.id)?.label)
    }
  })

  it('writes the tooltip as the name, the key and the hint', () => {
    const undo = COMMANDS.find((c) => c.id === 'undo')
    expect(commandTooltip(undo, undefined, true)).toBe(`Undo (⌘Z)\n${undo.hint}`)
    const flip = COMMANDS.find((c) => c.id === 'flip')
    expect(commandTooltip(flip, undefined, true)).toBe(`Flip\n${flip.hint}`)
    expect(commandProps('undo')).toMatchObject({ 'data-command': 'undo', 'aria-keyshortcuts': 'Control+Z' })
    expect(commandProps('flip')['aria-keyshortcuts']).toBeUndefined()
  })

  it('finds a command by a word of its hint, after names and keywords', () => {
    expect(searchCommands(listed, 'brush strokes')).toEqual([])
    const word = searchCommands(listed, 'photo')
    expect(word.map((c) => c.id)).toContain('removeBackground')
    expect(searchCommands(listed, 'export')[0].id).toBe('export')
  })
})

// Which command a button runs, by the handler its onClick calls.
const HANDLERS = {
  onUndo: 'undo',
  onRedo: 'redo',
  onSaveProject: 'save',
  onExport: 'export',
  onOpenProjects: 'projects',
  onImportVideo: 'importVideo',
  onToggleOrientation: 'toggleOrientation',
  onOpenPalette: 'palette',
  onOpenShortcuts: 'help',
  onAddText: 'addText',
  onAddElement: 'addElement',
  onDuplicate: 'duplicate',
  onDuplicateText: 'duplicate',
  onRemove: 'delete',
  onRemoveText: 'delete',
  onRemoveSpeaker: 'delete',
  onDeleteLayer: 'delete',
  onFit: 'fitToHeadline',
  onBehindText: 'behindText',
  onAutoFrameSpeaker: 'autoFrame',
  onTriggerRemoveBackground: 'removeBackground',
  onMatchHeadSizes: 'matchHeadSizes',
  onCheckPicture: 'checkPicture',
  onToggleSafeAreas: 'safeAreas',
  onFitInside: 'fitInside',
  onResetSpeakerTransform: 'resetPosition',
  flipX: 'flip',
  threshold: 'resetMask',
}

const dir = join(import.meta.dirname, '..', 'components')
const files = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(d, e.name)) : e.name.endsWith('.jsx') ? [join(d, e.name)] : []
  )
const buttons = files(dir).flatMap((file) => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX)
  const list = []
  const visit = (node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'button') {
      const attributes = node.openingElement.attributes.properties
      const onClick = attributes.find((a) => a.name?.getText() === 'onClick')?.getText() ?? ''
      list.push({
        where: `${file.slice(dir.length + 1)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`,
        opening: node.openingElement.getText(),
        onClick,
        text: node.children.filter(ts.isJsxText).map((t) => t.text.trim()).join(''),
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return list
})

describe('buttons', () => {
  it('ties every button that runs a command to it', () => {
    const loose = buttons.flatMap(({ where, onClick, opening }) => {
      const handler = Object.keys(HANDLERS).find((name) => new RegExp(`\\b${name}\\b`).test(onClick))
      return handler && !opening.includes('commandProps(') ? [`${where} ${HANDLERS[handler]}`] : []
    })
    expect(loose).toEqual([])
  })

  it('passes its words through buttonText, so a Mac shows them in Title Case', () => {
    expect(buttons.filter((b) => /[a-z]{2}/i.test(b.text)).map((b) => `${b.where} ${b.text}`)).toEqual([])
  })

  it('writes Title Case on a Mac only', () => {
    expect(buttonText('Fit to headline', true)).toBe('Fit to Headline')
    expect(buttonText('Fit to headline', false)).toBe('Fit to headline')
  })
})

describe('the palette', () => {
  let root, container
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('draws each command with its icon and says what the highlighted one does', () => {
    Element.prototype.scrollIntoView ??= () => {}
    container = document.body.appendChild(document.createElement('div'))
    root = createRoot(container)
    act(() =>
      root.render(
        h(CommandPalette, { layerId: null, project: createDefaultProject(), isEnabled: () => true, onRun: vi.fn(), onClose: vi.fn() })
      )
    )
    const options = [...document.querySelectorAll('[role="option"]')]
    expect(options.length).toBeGreaterThan(5)
    for (const option of options) expect(option.querySelector('svg')).toBeTruthy()
    const input = document.querySelector('[role="combobox"]')
    const hint = document.getElementById(input.getAttribute('aria-describedby'))
    expect(hint.textContent).toBe(COMMANDS.find((c) => c.id === 'undo').hint)
    act(() => options[1].dispatchEvent(new MouseEvent('mousemove', { bubbles: true })))
    expect(hint.textContent).toBe(COMMANDS.find((c) => c.id === 'redo').hint)
  })
})
