// The page follows the Mac: light or dark from the system, and the accent colour the person
// chose in System Settings, read by the desktop app (Selkeä, "Using the tokens in an app").
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { syncSystemAccent, followSystemAppearance } from '../services/systemAccent'

type Win = { pywebview?: { api: Record<string, unknown> } }
const root = document.documentElement
const setApi = (system_accent?: () => Promise<unknown>) => {
  ;(window as unknown as Win).pywebview = system_accent ? { api: { system_accent } } : undefined
}
const LIGHT: Record<string, string> = {
  '--accent': '#07705f',
  '--accent-text': '#04503f',
  '--accent-subtle': '#98cdc2',
  '--focus-ring': '#055e51',
}

beforeEach(() => {
  for (const [name, value] of Object.entries(LIGHT)) document.body.style.setProperty(name, value)
})
afterEach(() => {
  root.removeAttribute('style')
  root.removeAttribute('data-theme')
  setApi()
  vi.unstubAllGlobals()
})

const read = (name: string) => LIGHT[name]

describe('syncSystemAccent', () => {
  it('fills buttons with the system accent itself', async () => {
    setApi(async () => '#007aff')
    expect(await syncSystemAccent(read)).toBe(true)
    expect(root.style.getPropertyValue('--accent-fill')).toBe('#007aff')
    expect(root.style.getPropertyValue('--accent')).toMatch(/^#[0-9a-f]{6}$/)
  })
  it('keeps the fallback in a browser tab, on a failure and on a nonsense answer', async () => {
    expect(await syncSystemAccent(read)).toBe(false)
    setApi(async () => { throw new Error('bridge gone') })
    expect(await syncSystemAccent(read)).toBe(false)
    setApi(async () => 'blue')
    expect(await syncSystemAccent(read)).toBe(false)
    expect(root.style.getPropertyValue('--accent-fill')).toBe('')
  })
  it('goes back to the fallback when the system stops giving an accent', async () => {
    setApi(async () => '#e0383e')
    await syncSystemAccent(read)
    setApi(async () => null)
    await syncSystemAccent(read)
    expect(root.style.getPropertyValue('--accent')).toBe('')
  })
})

describe('followSystemAppearance', () => {
  it('sets the theme from the system and follows a change', () => {
    let listener: () => void = () => {}
    const query = { matches: true, addEventListener: (_: string, l: () => void) => (listener = l), removeEventListener: vi.fn() }
    vi.stubGlobal('matchMedia', () => query)
    const changed = vi.fn()
    window.addEventListener('appearancechange', changed)
    const stop = followSystemAppearance()
    expect(root.dataset.theme).toBe('dark')
    query.matches = false
    listener()
    expect(root.dataset.theme).toBe('light')
    expect(changed).toHaveBeenCalled()
    stop()
    window.removeEventListener('appearancechange', changed)
    expect(query.removeEventListener).toHaveBeenCalled()
  })
})
