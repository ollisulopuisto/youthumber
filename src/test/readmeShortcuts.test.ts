// The README restates the shortcuts by hand. This fails when the registry and the README
// table drift apart, so a rebound key cannot leave the documentation saying the old one.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { SHORTCUTS, type KeyBinding } from '../modules/shortcuts/shortcuts'

const readme = readFileSync(resolve(import.meta.dirname, '../../README.md'), 'utf8')
const table = readme.slice(readme.indexOf('### Keyboard shortcuts'))

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

/** How the README writes a binding: 'Ctrl/⌘ Shift Z', 'Delete', 'Esc', '?'. Null for arrows. */
function readmeText(binding: KeyBinding): string | null {
  if (ARROWS.has(binding.key)) return null
  const key = binding.key === 'Escape' ? 'Esc' : binding.key.length === 1 ? binding.key.toUpperCase() : binding.key
  // '?' already implies Shift, so the README (like the registry matcher) writes it bare.
  const shift = binding.shift && binding.key !== '?' ? 'Shift ' : ''
  return `${binding.mod ? 'Ctrl/⌘ ' : ''}${shift}${key}`
}

it('lists every non-arrow binding of the registry in the README shortcut table', () => {
  const missing: string[] = []
  // Palette-scoped shortcuts (Option+digit) are documented in one prose row, not per binding.
  for (const shortcut of SHORTCUTS.filter((s) => !s.scope)) {
    for (const binding of shortcut.bindings) {
      const text = readmeText(binding)
      if (text && !table.includes(text)) missing.push(`${shortcut.id}: ${text}`)
    }
  }
  expect(missing).toEqual([])
})
