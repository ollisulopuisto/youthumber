// The Settings view (Selkeä, Settings): opens with ⌘, inside the window, a pane at a time, and
// every change applies at once. Language and density are kept for the next start.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SettingsView from '../components/SettingsView'
import { language, setLanguagePreference } from '../i18n/i18n'
import { density, setDensity } from '../services/density'
import { matchShortcut } from '../modules/shortcuts/shortcuts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container, root
const onClose = vi.fn()
const byText = (text) => [...container.querySelectorAll('button, label, h1')].find((e) => e.textContent.trim() === text)

beforeEach(() => {
  localStorage.clear()
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => root.render(h(SettingsView, { onClose })))
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  setLanguagePreference('system')
  setDensity('comfortable')
})

it('opens with the platform key', () => {
  const key = { key: ',', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, target: document.body }
  expect(matchShortcut(key, true)).toBe('settings')
})

it('changes the language at once and remembers it', () => {
  expect(container.querySelector('h1').textContent).toBe('General')
  const select = container.querySelector('select')
  act(() => {
    select.value = 'fi'
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(language()).toBe('fi')
  expect(container.querySelector('h1').textContent).toBe('Yleiset')
  expect(localStorage.getItem('language')).toBe('fi')
})

it('shows the choice even when the language stays the same', () => {
  const select = container.querySelector('select')
  for (const choice of ['en', 'system']) {
    act(() => {
      select.value = choice
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(language()).toBe('en')
    expect(select.value).toBe(choice)
  }
})

it('offers test versions only where the app can update itself, and shows what the app says', async () => {
  expect(container.querySelector('input[type="checkbox"]')).toBeNull()
  const api = { test_versions: vi.fn(async () => false), set_test_versions: vi.fn(async (on) => on) }
  window.pywebview = { api }
  try {
    act(() => root.unmount())
    root = createRoot(container)
    await act(async () => root.render(h(SettingsView, { onClose })))
    const box = container.querySelector('input[type="checkbox"]')
    expect(box.checked).toBe(false)
    await act(async () => box.click())
    expect(api.set_test_versions).toHaveBeenCalledWith(true)
    expect(box.checked).toBe(true)
    api.set_test_versions.mockResolvedValue(true)
    await act(async () => box.click())
    expect(box.checked).toBe(true)
  } finally {
    delete window.pywebview
  }
})

it('changes the density at once and remembers it', () => {
  act(() => byText('Appearance').click())
  expect(container.querySelector('h1').textContent).toBe('Appearance')
  act(() => container.querySelector('input[value="compact"]').click())
  expect(density()).toBe('compact')
  expect(document.documentElement.dataset.density).toBe('compact')
  expect(localStorage.getItem('density')).toBe('compact')
})

it('picks a pane from a toolbar, by position and with the arrows, and remembers it', () => {
  const tabs = () => [...container.querySelectorAll('[role="tab"]')]
  expect(tabs().map((tab) => tab.textContent)).toEqual(['General', 'Appearance'])
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', ctrlKey: true, bubbles: true })))
  expect(container.querySelector('h1').textContent).toBe('Appearance')
  act(() => tabs()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })))
  expect(container.querySelector('h1').textContent).toBe('General')
  act(() => tabs()[1].click())
  act(() => root.unmount())
  root = createRoot(container)
  act(() => root.render(h(SettingsView, { onClose })))
  expect(container.querySelector('h1').textContent).toBe('Appearance')
})

it('closes with Escape and with the back button', () => {
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  act(() => container.querySelector('button[aria-label="Back"]').click())
  expect(onClose).toHaveBeenCalledTimes(2)
})
