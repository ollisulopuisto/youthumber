// Interface copy and styling stay literal: no decorative emoji in labels, no model names in
// visible text, no pulsing on an always-on state, no gradient buttons. Icon-only glyphs
// (delete, visibility) are functional and not covered here.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

const dir = join(__dirname, '..', 'components')
const files = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(d, e.name)) : /\.(jsx|tsx)$/.test(e.name) ? [join(d, e.name)] : []
  )
const sources = files(dir).map((f) => ({ f: f.slice(dir.length + 1), text: readFileSync(f, 'utf8') }))

const offenders = (re: RegExp) =>
  sources.filter((s) => re.test(s.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).map((s) => s.f)

describe('UI smells', () => {
  it('has no decorative emoji in labels', () => {
    expect(offenders(/[✨🎬🎯📺💾🎲📁😵]/u)).toEqual([])
  })
  it('does not show the matting model name to users', () => {
    expect(offenders(/BiRefNet/)).toEqual([])
  })
  it('does not pulse an always-on state', () => {
    expect(offenders(/animate-pulse/)).toEqual([])
  })
  it('has no gradient buttons or progress bars', () => {
    expect(offenders(/bg-gradient-to-/)).toEqual([])
  })
  // Selkeä: icon-only controls use its SVG icons (currentColor), never emoji.
  it('has no emoji icons for delete or visibility', () => {
    expect(offenders(/[🗑👁🚫]/u)).toEqual([])
  })
  // Selkeä: sentence case for every label.
  it('writes button labels in sentence case', () => {
    expect(offenders(/Remove Background|Re-run Remover|Auto-Frame|Delete Project|Delete Show Preset/)).toEqual([])
  })
})
