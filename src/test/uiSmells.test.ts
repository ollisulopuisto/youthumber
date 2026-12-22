// Interface copy and styling stay literal: no decorative emoji in labels, no model names in
// visible text, no pulsing on an always-on state, no gradient buttons. Icon-only glyphs
// (delete, visibility) are functional and not covered here.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { defaultRemoverRegistry } from '../services/background-removal'
import { describe, it, expect } from 'vitest'

const dir = join(__dirname, '..', 'components')
const files = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(d, e.name)) : /\.(jsx|tsx)$/.test(e.name) ? [join(d, e.name)] : []
  )
const sources = files(dir).map((f) => ({ f: f.slice(dir.length + 1), text: readFileSync(f, 'utf8') }))

const offenders = (re: RegExp) =>
  sources.filter((s) => re.test(s.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).map((s) => s.f)

/** Every match with its file, for the checks where the match says what to fix. */
const found = (re: RegExp) =>
  [...sources, { f: 'App.jsx', text: readFileSync(join(dir, '..', 'App.jsx'), 'utf8') }].flatMap((s) =>
    [...s.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(new RegExp(re, 'g'))].map((m) => `${s.f}: ${m[0].trim()}`)
  )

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
  // A whole sentence may name a panel or the Mac; a label (no full stop, no "Mac") has one capital.
  it('writes every label on the page in sentence case', () => {
    const label = />\s*[A-Z][a-z]+(?: (?:[a-z]+ )*[A-Z][a-z]+)+[^<{]*<|(?:title|aria-label|placeholder)="[A-Z][a-z]+ (?:[a-z]+ )*[A-Z][a-z]+[^"]*"/
    expect(found(label).filter((m) => !/\.\s*(?:<|"$)|\bMac\b/.test(m))).toEqual([])
  })
  // Selkeä, Messages: a toast or the app's own dialog, never the browser's.
  it('never uses the browser alert, confirm or prompt', () => {
    expect(found(/(?<![\w.])(?:window\.)?(?:alert|confirm|prompt)\((?!\))/)).toEqual([])
  })
  it('does not name a library, model or vendor in what the user picks', () => {
    const vendor = /WASM|WebAssembly|WebGPU|imgly|BiRefNet|RMBG|Core ?ML|Neural Engine/
expect(found(new RegExp(`(?:title|label|placeholder)="[^"]*(?:${vendor.source})|>\\s*[^<>{}=;]*(?:${vendor.source})[^<>{}=;]*<`))).toEqual([])
    expect(defaultRemoverRegistry.list().map((r) => r.name).filter((n) => vendor.test(n))).toEqual([])
  })
})
