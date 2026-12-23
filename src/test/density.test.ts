// Selkeä, Density: controls are 32 px high (28 px in a panel, 40 px in the top bar), and compact
// reads the tokens with -compact added. One rule sets the height; no control writes its own.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '../styles/index.css'), 'utf8')
const tokens = readFileSync(join(__dirname, '../styles/selkea-tokens.css'), 'utf8')
const files = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : e.name.endsWith('.jsx') ? [join(d, e.name)] : []))

it('switches every size token that has a compact value', () => {
  const block = css.match(/html\[data-density="compact"\] \{([^}]*)\}/)![1]
  const used = [...new Set([...css.matchAll(/var\(--([\w-]+)\)/g)].map((m) => m[1]))]
  const missing = [...tokens.matchAll(/--([\w-]+)-compact:/g)]
    .map((m) => m[1])
    .filter((name) => used.includes(name) && !block.includes(`--${name}: var(--${name}-compact)`))
  expect(missing).toEqual([])
  for (const name of ['control-h', 'control-h-sm', 'control-h-lg', 'text-xs', 'text-md', 'pad-panel']) expect(block).toContain(`--${name}:`)
})

it('sets the control height in one place', () => {
  expect(css).toMatch(/min-height: var\(--control-min, var\(--control-h\)\)/)
  const own = files(join(__dirname, '../components')).flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/<(button|select|input)\b(?:(?!<\/|\/>)[\s\S])*?className=(?:"|\{`)([^"`]*)/g)]
      .filter((m) => /(?:^|\s)h-\d/.test(m[2]) && !/\bswatch\b/.test(m[2]))
      .map((m) => `${f.split('/').pop()}: ${m[2].slice(0, 60)}`)
  )
  expect(own).toEqual([])
})
