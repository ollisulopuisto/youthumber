// Selkeä, Density: compact reads the tokens with -compact added. The heights themselves are
// measured in browser-tests/controls.spec.js.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => localStorage.clear())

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

it('starts with the density chosen last, and comfortable before any choice', async () => {
  const start = async () => {
    vi.resetModules()
    const { density } = await import('../services/density')
    return [density(), document.documentElement.dataset.density]
  }
  expect(await start()).toEqual(['comfortable', 'comfortable'])
  const { setDensity } = await import('../services/density')
  setDensity('compact')
  expect(document.documentElement.dataset.density).toBe('compact')
  expect(await start()).toEqual(['compact', 'compact'])
})
