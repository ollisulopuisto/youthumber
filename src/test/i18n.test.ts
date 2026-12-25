// Selkeä: every visible string comes from the locale files, and every language has every key.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import en from '../i18n/en.json'
import fi from '../i18n/fi.json'
import { language, setLanguagePreference, systemLanguage, t } from '../i18n/i18n'
import { buttonText } from '../modules/commands/buttonText'
import { COMMANDS } from '../modules/commands/commands'
import { ELEMENTS } from '../data/elements'
import { buildNativeMenuSpec } from '../services/nativeMenu'

const EN = en as Record<string, string>
const FI = fi as Record<string, string>
const src = join(__dirname, '..')
const files = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === 'test' ? [] : files(join(d, e.name))) : /\.(jsx?|ts)$/.test(e.name) ? [join(d, e.name)] : []
  )
const params = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

afterEach(() => setLanguagePreference('system'))

describe('locale files', () => {
  it('have the same keys, and the same placeholders in each', () => {
    expect(Object.keys(FI).sort()).toEqual(Object.keys(EN).sort())
    expect(Object.keys(EN).filter((k) => String(params(EN[k])) !== String(params(FI[k])))).toEqual([])
    expect(Object.entries({ ...EN, ...FI }).filter(([, v]) => !v.trim())).toEqual([])
  })

  it('are in sentence case, without vendor names or exclamation marks', () => {
    const label = /^[^.!?:…]*[A-Z][a-zäö]+(?: [a-zäö]+)* [A-Z][a-zäö]+/
    // Names of the app's own parts, and of keys, keep their capital inside a sentence.
    const names = /\bMac\b|YouThumber|YouTube|\bShorts\b|Finder|\bShift\b|the (?:Layers|Save|Background) /
    const bad = Object.entries(EN).filter(([k, v]) => !k.startsWith('menu.window') && label.test(v.replace(/\{\w+\}/g, '')) && !names.test(v))
    expect(bad).toEqual([])
    for (const all of [EN, FI]) expect(Object.values(all).filter((v) => /WASM|WebGPU|BiRefNet|Core ?ML|Neural|\w!/.test(v))).toEqual([])
  })

  it('hold every key the code asks for, and none it does not', () => {
    const code = files(src).map((f) => readFileSync(f, 'utf8')).join('\n')
    const asked = new Set([...code.matchAll(/\bt\(\s*'([\w.-]+)'/g)].map((m) => m[1]))
    const prefixes = [
      ...[...code.matchAll(/\bt\(\s*`([\w.-]+\.)\$\{/g)].map((m) => m[1]),
      ...[...code.matchAll(/\btranslated\('(\w+)'/g)].map((m) => `${m[1]}.`),
    ]
    expect([...asked].filter((k) => !(k in EN) && !(`${k}.one` in EN))).toEqual([])
    const known = (k: string) => asked.has(k) || asked.has(k.replace(/\.one$/, '')) || code.includes(`'${k}'`) || prefixes.some((p) => k.startsWith(p))
    expect(Object.keys(EN).filter((k) => !known(k))).toEqual([])
  })
})

describe('the code', () => {
  // Units, file formats, the app's own name, and names of keys say the same in every language.
  const SAME = /^(?:YouThumber|JPG|PNG|px|OK|Enter|Command|Ctrl|[\d×:]+)$/
  it('writes no visible text of its own', () => {
    const found: string[] = []
    for (const file of files(src)) {
      const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JSX)
      const report = (node: ts.Node, text: string) => {
        if (/[A-Za-z]{2}/.test(text.replace(/\$\{[^}]*\}/g, '')) && !SAME.test(text.trim()))
          found.push(`${file.slice(src.length + 1)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${text.trim()}`)
      }
      const literal = (node?: ts.Node) => node && (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node))
      /** What an expression can show: also the choices in `a ? 'one' : 'many'` and `a || 'none'`. */
      const shown = (node?: ts.Expression): ts.Expression[] => {
        if (!node) return []
        if (ts.isParenthesizedExpression(node)) return shown(node.expression)
        if (ts.isConditionalExpression(node)) return [...shown(node.whenTrue), ...shown(node.whenFalse)]
        if (ts.isBinaryExpression(node)) return /^(\|\||&&|\?\?)$/.test(node.operatorToken.getText()) ? shown(node.right) : []
        return literal(node) ? [node] : []
      }
      const visit = (node: ts.Node) => {
        if (ts.isJsxText(node)) report(node, node.text)
        if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent))
          for (const text of shown(node.expression)) report(node, text.getText().slice(1, -1))
        if (ts.isJsxAttribute(node) && /^(title|aria-label|placeholder|alt|label)$/.test(node.name.getText())) {
          const value = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer
          for (const text of shown(value as ts.Expression)) report(node, text.getText().slice(1, -1))
        }
        if (ts.isCallExpression(node) && /^(buttonText|showToast|showError|setProblem|setError)$/.test(node.expression.getText()) && literal(node.arguments[0]))
          report(node, node.arguments[0].getText().slice(1, -1))
        if (ts.isPropertyAssignment(node) && /^(label|hint|description)$/.test(node.name.getText()) && literal(node.initializer) && !/^'(?:\.\w+)?'$/.test(node.initializer.getText())) report(node, node.initializer.getText().slice(1, -1))
        ts.forEachChild(node, visit)
      }
      visit(source)
    }
    expect(found).toEqual([])
  })
})

describe('t', () => {
  it('follows the system until a language is chosen', () => {
    expect(systemLanguage(['fi-FI', 'en-US'])).toBe('fi')
    expect(systemLanguage(['sv-SE', 'fi-FI'])).toBe('fi')
    expect(systemLanguage(['de'])).toBe('en')
    expect(language()).toBe('en')
    setLanguagePreference('fi')
    expect(language()).toBe('fi')
    expect(document.documentElement.lang).toBe('fi')
    expect(t('cmd.undo')).toBe('Kumoa')
  })

  it('fills in values and picks the singular', () => {
    expect(t('toolbar.speakerCount', { count: 1 })).toBe('1 speaker')
    expect(t('toolbar.speakerCount', { count: 3 })).toBe('3 speakers')
    setLanguagePreference('fi')
    expect(t('toolbar.speakerCount', { count: 3 })).toBe('3 puhujaa')
  })

  it('reaches the commands, the drawn elements and the Mac menu, which keeps sentence case in Finnish', () => {
    setLanguagePreference('fi')
    expect(COMMANDS.find((c) => c.id === 'duplicate')!.label).toBe('Monista')
    expect(ELEMENTS.find((e: { id: string }) => e.id === 'heart')!.name).toBe('Sydän')
    expect(buttonText('Sovita otsikkoon', true)).toBe('Sovita otsikkoon')
    const spec = buildNativeMenuSpec() as { id: string; label: string; items: { id?: string; label?: string }[] }[]
    expect(spec.find((m) => m.id === 'edit')!.label).toBe('Muokkaa')
    expect(spec.flatMap((m) => m.items).find((i) => i.id === 'newProject')!.label).toBe('Uusi projekti')
  })
})
