// Selkeä, Density: compact reads the tokens with -compact added. The heights themselves are
// measured in browser-tests/controls.spec.js.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '../styles/index.css'), 'utf8')
const tokens = readFileSync(join(__dirname, '../styles/selkea-tokens.css'), 'utf8')

it('switches every size token that has a compact value', () => {
  const block = css.match(/html\[data-density="compact"\] \{([^}]*)\}/)![1]
  const used = [...new Set([...css.matchAll(/var\(--([\w-]+)\)/g)].map((m) => m[1]))]
  const missing = [...tokens.matchAll(/--([\w-]+)-compact:/g)]
    .map((m) => m[1])
    .filter((name) => used.includes(name) && !block.includes(`--${name}: var(--${name}-compact)`))
  expect(missing).toEqual([])
  for (const name of ['control-h', 'control-h-sm', 'control-h-lg', 'text-xs', 'text-md', 'pad-panel']) expect(block).toContain(`--${name}:`)
})
