/** How roomy the interface is (Selkeä, Density). index.css reads `data-density` on <html>. */
import { useSyncExternalStore } from 'react'

export type Density = 'comfortable' | 'compact'

const STORAGE_KEY = 'density'
const listeners = new Set<() => void>()

function stored(): Density {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

let current = stored()
document.documentElement.dataset.density = current

export const density = (): Density => current

export function setDensity(next: Density) {
  current = next
  document.documentElement.dataset.density = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Private windows may refuse storage; the choice then lasts for this session.
  }
  listeners.forEach((listener) => listener())
}

export function useDensity(): Density {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, density)
}
