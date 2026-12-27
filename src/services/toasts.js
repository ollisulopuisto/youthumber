// Short messages at the bottom of the window (Selkeä, Messages): what happened, in one
// sentence, with Undo where there is something to undo. Shown by components/Toasts.jsx.

let toasts = []
let nextId = 1
const listeners = new Set()

const set = (next) => {
  toasts = next
  for (const listener of listeners) listener()
}

export const getToasts = () => toasts

export function subscribeToasts(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Shows `message`. `kind: 'error'` stays until closed; anything else leaves by itself.
 * `action` is one button, `{ label, run }`. A message with the `key` of one that is up takes
 * its place. Returns the toast's id.
 */
export function showToast(message, { kind = 'info', action, key } = {}) {
  const old = key && toasts.find((t) => t.key === key)
  if (old) {
    set(toasts.map((t) => (t === old ? { id: old.id, message, kind, action, key } : t)))
    return old.id
  }
  const id = nextId++
  // The same message again replaces the first; three at most, the oldest leaves.
  set([...toasts.filter((t) => t.message !== message), { id, message, kind, action, key }].slice(-3))
  return id
}

export const showError = (message) => showToast(message, { kind: 'error' })
export const dismissToast = (id) => set(toasts.filter((t) => t.id !== id))
export const clearToasts = () => set([])
