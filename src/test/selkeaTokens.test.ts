// Selkeä, "Checking an app": check 1 (contrast) and check 2 (tokens only). The colours, radii
// and shadows of the interface come from Selkeä's tokens and nowhere else. What the user makes
// (the thumbnail, its palettes and textures) is content and is not covered.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { accentTokens, ACCENT_BASE } from '../services/systemAccent'

const src = join(__dirname, '..')
const css = (name: string) => readFileSync(join(src, 'styles', name), 'utf8')
const files = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(d, e.name)) : /\.jsx$/.test(e.name) ? [join(d, e.name)] : []
  )
const sources = [...files(join(src, 'components')), join(src, 'App.jsx')].map((f) => ({
  f: f.slice(src.length + 1),
  text: readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''),
}))

/** Every place `re` matches, as "file: match", so a failure names what to fix. */
const found = (re: RegExp) =>
  sources.flatMap((s) => [...s.text.matchAll(new RegExp(re, 'g'))].map((m) => `${s.f}: ${m[0]}`))

type Rgb = [number, number, number]
function theme(name: 'light' | 'dark'): Map<string, string> {
  const text = css('selkea-tokens.css')
  const start = text.indexOf(name === 'light' ? ':root, [data-theme="light"]' : '[data-theme="dark"]')
  const block = text.slice(start, text.indexOf('\n}', start))
  return new Map([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map(lin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// macOS's eight accent colours (System Settings > Appearance).
const MAC_ACCENTS = {
  blue: '#007aff',
  purple: '#953d96',
  pink: '#f74f9e',
  red: '#e0383e',
  orange: '#f7821b',
  yellow: '#ffc600',
  green: '#62ba46',
  graphite: '#8c8c8c',
}

describe('Selkeä: contrast', () => {
  const surfaces = ['app', 'panel', 'raised', 'sunken', 'hover', 'active'].map((s) => `--surface-${s}`)
  for (const name of ['light', 'dark'] as const) {
    const base = theme(name)
    const check = (tokens: Map<string, string>) => {
      const bad: string[] = []
      const need = (fg: string, bg: string, min: number) => {
        const r = ratio(tokens.get(fg)!, tokens.get(bg)!)
        if (r < min) bad.push(`${fg} on ${bg}: ${r.toFixed(2)} < ${min}`)
      }
      for (const s of surfaces) {
        for (const t of ['--text', '--text-secondary', '--text-tertiary', '--accent-text']) need(t, s, 4.5)
        need('--focus-ring', s, 3)
        need('--accent', s, 3)
      }
      need('--text-on-accent-fill', '--accent-fill', 4.5)
      need('--text-on-accent-fill', '--accent-fill-hover', 4.5)
      need('--text', '--accent-subtle', 4.5)
      need('--danger-text', '--danger-subtle', 4.5)
      need('--danger-text', '--surface-panel', 4.5)
      need('--danger-text', '--surface-raised', 4.5)
      need('--ok-text', '--surface-panel', 4.5)
      need('--text-on-danger', '--danger', 4.5)
      return bad
    }
    it(`holds in the ${name} theme with the fallback accent`, () => {
      expect(check(base)).toEqual([])
    })
    it.each(Object.entries(MAC_ACCENTS))(`holds in the ${name} theme with the Mac's %s accent`, (_n, hex) => {
      const accent = accentTokens(hex, (token: string) => base.get(token)!)
      expect(accent).not.toBeNull()
      expect(check(new Map([...base, ...accent!]))).toEqual([])
    })
  }

  it('maps the fallback accent onto itself', () => {
    expect(theme('light').get('--accent')).toBe(ACCENT_BASE)
    for (const name of ['light', 'dark'] as const) {
      const base = theme(name)
      const out = accentTokens(ACCENT_BASE, (token: string) => base.get(token)!)!
      for (const token of ['--accent', '--accent-text', '--accent-subtle', '--focus-ring']) {
        rgb(out.get(token)!).forEach((v, i) => expect(Math.abs(v - rgb(base.get(token)!)[i])).toBeLessThan(2 / 255))
      }
    }
  })
})

describe('Selkeä: tokens only', () => {
  it('uses no stock palette, black or white', () => {
    expect(
      found(/\b(?:bg|text|border|outline|ring|accent|fill|stroke|divide|placeholder|from|to|via)-(?:[a-z]+-\d{2,3}|black|white)\b[\w/]*/)
    ).toEqual([])
  })
  it('uses no colour literal in a class or a style', () => {
    expect(found(/-\[[^\]]*(?:#[0-9a-fA-F]{3}|rgba?\()[^\]]*\]/)).toEqual([])
    expect(found(/style=\{\{[^}]*(?:#[0-9a-fA-F]{3}|rgba?\()[^}]*\}/)).toEqual([])
    expect(found(/\b(?:cornerColor|cornerStrokeColor|borderColor):\s*'#\w+'/)).toEqual([])
  })
  it('takes every radius from the scale', () => {
    expect(found(/\brounded(?:-[a-z]{1,2})?(?=[\s"'`])/).filter((m) => !/rounded-(?:xs|sm|md|lg)$/.test(m))).toEqual([])
    expect(found(/\brounded-(?:\[|xl|2xl|3xl|full)[^\s"'`]*/)).toEqual([])
  })
  it('has two shadows, and none of its own', () => {
    expect(found(/\b(?:shadow|drop-shadow)-(?!raised\b|dialog\b)[a-z0-9[][^\s"'`,;:)]*(?=[\s"'`])/)).toEqual([])
    expect(found(/\bbackdrop-blur\S*/)).toEqual([])
  })
  it('takes type sizes and weights from the scale', () => {
    expect(found(/\btext-(?:\[\d[^\]]*\]|base|[2-9]xl)/)).toEqual([])
    expect(found(/\bfont-(?:bold|extrabold|black|light|thin)\b(?=[\s"'`])/)).toEqual([])
  })
  it('keeps colour literals out of the stylesheet; they live in the token files', () => {
    const own = css('index.css').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(own.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/g) ?? []).toEqual([])
  })
})
