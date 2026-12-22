// The keyboard focus ring is one rule for every control (Selkeä: 2 px focus-ring, 2 px offset),
// in styles/index.css. A control keeps it as long as nothing on it takes the outline away.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from 'vitest'

const css = readFileSync(join(import.meta.dirname, '../styles/index.css'), 'utf8')

export function expectFocusRing(element) {
  expect(css).toMatch(
    /:where\(button, [^)]*\):focus-visible \{\s*outline: 2px solid var\(--focus-ring\);\s*outline-offset: 2px;/
  )
  const name = element.getAttribute('aria-label') || element.textContent
  expect(element.className, `"${name}" takes its focus ring away`).not.toMatch(/outline-(none|hidden|0)\b/)
}
