/**
 * The interface's words. Every visible string has a key in en.json and fi.json; `t` gives it in
 * the language in use. That is the system's, unless the user chose one in Settings.
 */
import { useSyncExternalStore } from 'react'
import en from './en.json'
import fi from './fi.json'

const WORDS = { en, fi } as Record<Language, Record<string, string>>

export type Language = 'en' | 'fi'
export type LanguagePreference = 'system' | Language

/** Each language under its own name, so a reader finds it whatever the interface speaks. */
export const LANGUAGES: { id: Language; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'fi', name: 'Suomi' },
]

const STORAGE_KEY = 'language'
const listeners = new Set<() => void>()

/** The first of the system's languages the app speaks. */
export function systemLanguage(wanted: readonly string[] = globalThis.navigator?.languages ?? []): Language {
  const known = wanted.map((tag) => tag.toLowerCase().split('-')[0]).find((tag) => tag in WORDS)
  return (known as Language) ?? 'en'
}

function storedPreference(): LanguagePreference {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY)
    return stored && stored in WORDS ? (stored as Language) : 'system'
  } catch {
    return 'system'
  }
}

let preference = storedPreference()
let current = preference === 'system' ? systemLanguage() : preference

function apply() {
  current = preference === 'system' ? systemLanguage() : preference
  if (typeof document !== 'undefined') document.documentElement.lang = current
  listeners.forEach((listener) => listener())
}
if (typeof document !== 'undefined') document.documentElement.lang = current
globalThis.window?.addEventListener?.('languagechange', apply)

export const language = (): Language => current
export const languagePreference = (): LanguagePreference => preference

export function setLanguagePreference(next: LanguagePreference) {
  preference = next
  try {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Private windows may refuse storage; the choice then lasts for this session.
  }
  apply()
}

/** Runs `listener` after each change of language. Returns the way to stop. */
export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The language in use, as state: the component draws again when it changes. */
export function useLanguage(): Language {
  return useSyncExternalStore(onLanguageChange, language)
}

/** The user's choice as state. It can change while the language stays: from the system's to the same one by name. */
export function useLanguagePreference(): LanguagePreference {
  return useSyncExternalStore(onLanguageChange, languagePreference)
}

function fill(words: Record<string, string>, key: string, values: Record<string, unknown>): string {
  // Both languages use the singular for exactly one.
  const text = (values.count === 1 && words[`${key}.one`]) || words[key] || key
  return text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole))
}

/** The words for `key`, with `{name}` filled from `values`. `count: 1` picks `<key>.one` where there is one. */
export function t(key: string, values: Record<string, unknown> = {}): string {
  return fill(WORDS[current], key, values)
}

/** `key` in every language, for telling a default name from one the user wrote. */
export function inEveryLanguage(key: string): string[] {
  return LANGUAGES.map(({ id }) => fill(WORDS[id], key, {}))
}

/**
 * `items` with fields read from the locale files each time they are asked for. `fields` maps a
 * field to what follows `<prefix>.<id>` in its key: { label: '', hint: '.hint' }.
 */
export function translated<T extends { id: string }, F extends string>(
  prefix: string,
  items: readonly T[],
  fields: Record<F, string>
): (T & Record<F, string>)[] {
  for (const item of items) {
    for (const [field, suffix] of Object.entries(fields)) {
      Object.defineProperty(item, field, { enumerable: true, get: () => t(`${prefix}.${item.id}${suffix}`) })
    }
  }
  return items as (T & Record<F, string>)[]
}
