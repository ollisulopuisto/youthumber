/**
 * Every keyboard shortcut in the editor. The key handler, the button tooltips, the
 * aria-keyshortcuts attributes and the shortcuts sheet all read this list, so what the UI
 * says a key does is always what it does.
 */
import { t } from '../../i18n/i18n'

export type ShortcutId =
  | 'undo'
  | 'redo'
  | 'newProject'
  | 'save'
  | 'export'
  | 'projects'
  | 'duplicate'
  | 'delete'
  | 'nudge'
  | 'nudgeFar'
  | 'bringForward'
  | 'sendBackward'
  | 'deselect'
  | 'palette'
  | 'settings'
  | 'help'
  | PaletteRowId

/** Palette-only shortcuts: Option/Alt plus a number runs the Nth visible result (2 to 9). */
export const PALETTE_ROW_NUMBERS = [2, 3, 4, 5, 6, 7, 8, 9] as const
export type PaletteRowId = `paletteRow${(typeof PALETTE_ROW_NUMBERS)[number]}`

export interface KeyBinding {
  /** Command on Mac; Control or Command elsewhere for existing host compatibility. */
  mod?: boolean
  shift?: boolean
  /** Option on Mac, Alt elsewhere. Only matched together with `code`. */
  alt?: boolean
  /** `KeyboardEvent.key`, lower-case for letters. */
  key: string
  /**
   * `KeyboardEvent.code`, the physical key. Set it where the typed character depends on the
   * layout (Option+2 is @ on a Finnish Mac); `key` is then only the label.
   */
  code?: string
}

export interface Shortcut {
  id: ShortcutId
  label: string
  group: 'Edit' | 'File' | 'Selection' | 'Help' | 'Command palette'
  /** `palette`: only live while the command palette is open; the editor's key handler ignores it. */
  scope?: 'palette'
  /** The first binding is the one tooltips show. */
  bindings: KeyBinding[]
  /** Also fires while typing in a text field, where the browser has nothing better to do with it. */
  inInputs?: boolean
}

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']

const DEFINITIONS: Omit<Shortcut, 'label'>[] = [
  { id: 'undo', group: 'Edit', bindings: [{ mod: true, key: 'z' }] },
  {
    id: 'redo',
    group: 'Edit',
    bindings: [
      { mod: true, shift: true, key: 'z' },
      { mod: true, key: 'y' },
    ],
  },
  { id: 'newProject', group: 'File', bindings: [{ mod: true, key: 'n' }], inInputs: true },
  { id: 'save', group: 'File', bindings: [{ mod: true, key: 's' }], inInputs: true },
  { id: 'export', group: 'File', bindings: [{ mod: true, key: 'e' }], inInputs: true },
  { id: 'projects', group: 'File', bindings: [{ mod: true, key: 'o' }], inInputs: true },
  {
    id: 'duplicate',
    group: 'Selection',
    bindings: [{ mod: true, key: 'd' }],
  },
  {
    id: 'delete',
    group: 'Selection',
    bindings: [{ key: 'Delete' }, { key: 'Backspace' }],
  },
  {
    id: 'nudge',
    group: 'Selection',
    bindings: ARROWS.map((key) => ({ key })),
  },
  {
    id: 'nudgeFar',
    group: 'Selection',
    bindings: ARROWS.map((key) => ({ shift: true, key })),
  },
  { id: 'bringForward', group: 'Selection', bindings: [{ mod: true, key: ']' }] },
  { id: 'sendBackward', group: 'Selection', bindings: [{ mod: true, key: '[' }] },
  { id: 'deselect', group: 'Selection', bindings: [{ key: 'Escape' }] },
  {
    id: 'palette',
    group: 'Help',
    bindings: [{ mod: true, key: 'k' }],
    inInputs: true,
  },
  { id: 'settings', group: 'File', bindings: [{ mod: true, key: ',' }], inInputs: true },
  { id: 'help', group: 'Help', bindings: [{ shift: true, key: '?' }] },
  ...PALETTE_ROW_NUMBERS.map(
    (n): Omit<Shortcut, 'label'> => ({
      id: `paletteRow${n}`,
      group: 'Command palette',
      scope: 'palette',
      bindings: [{ alt: true, key: String(n), code: `Digit${n}` }],
    })
  ),
]

/** Each named as its command is (`cmd.<id>` in the locale files), or as the palette row it runs. */
export const SHORTCUTS: Shortcut[] = DEFINITIONS.map((shortcut) => ({
  ...shortcut,
  get label() {
    return shortcut.scope === 'palette'
      ? t('shortcuts.paletteRow', { n: shortcut.id.slice('paletteRow'.length) })
      : t(`cmd.${shortcut.id}`)
  },
}))

/** The groups the shortcuts sheet lists; palette-only shortcuts are shown by the palette itself. */
export const SHORTCUT_GROUPS = ['File', 'Edit', 'Selection', 'Help'] as const

const byId = new Map(SHORTCUTS.map((s) => [s.id, s]))

export function getShortcut(id: ShortcutId): Shortcut {
  return byId.get(id)!
}

interface PlatformInfo {
  platform?: string
  userAgentData?: { platform?: string }
}

export function isMacPlatform(nav: PlatformInfo | undefined = globalThis.navigator as PlatformInfo | undefined): boolean {
  const platform = nav?.userAgentData?.platform || nav?.platform || ''
  return /mac|iphone|ipad/i.test(platform)
}

/** Text fields, where plain keys type and ⌘Z undoes typing rather than the project. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  if (el.isContentEditable) return true
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
  if (el.tagName !== 'INPUT') return false
  // Sliders, checkboxes and colour swatches don't take typing.
  const type = (el as HTMLInputElement).type
  return !['range', 'checkbox', 'radio', 'color', 'button', 'submit', 'file'].includes(type)
}

/** Fields the arrow keys already move: text fields, and sliders and radio buttons too. */
function takesArrowKeys(target: EventTarget | null): boolean {
  return isTypingTarget(target) || (target as HTMLElement | null)?.tagName === 'INPUT'
}

/** How far a nudge shortcut moves the selection, in canvas px: Shift moves 10. */
export function nudgeOffset(key: string, far: boolean): { dx: number; dy: number } | null {
  const step = far ? 10 : 1
  if (key === 'ArrowLeft') return { dx: -step, dy: 0 }
  if (key === 'ArrowRight') return { dx: step, dy: 0 }
  if (key === 'ArrowUp') return { dx: 0, dy: -step }
  if (key === 'ArrowDown') return { dx: 0, dy: step }
  return null
}

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'target'> &
  Partial<Pick<KeyboardEvent, 'code'>>

// Many layouts type these with Option/AltGr (on a Finnish Mac, ] is ⌥9), so Alt is allowed.
const ALT_TYPED_KEYS = new Set(['[', ']'])

function matches(binding: KeyBinding, event: KeyEventLike, mac: boolean): boolean {
  // Physical-key bindings (Option+digit): the layout decides `key`, so compare `code`, and
  // allow no other modifier.
  if (binding.code) {
    return (
      event.code === binding.code &&
      Boolean(binding.alt) === event.altKey &&
      Boolean(binding.mod) === (event.metaKey || event.ctrlKey) &&
      Boolean(binding.shift) === event.shiftKey
    )
  }
  const mod = mac ? event.metaKey && !event.ctrlKey : event.metaKey || event.ctrlKey
  if (mac && event.ctrlKey) return false
  if (Boolean(binding.mod) !== mod) return false
  if (ALT_TYPED_KEYS.has(binding.key)) return event.key === binding.key
  if (event.altKey) return false
  // '?' already implies Shift, and keyboard layouts disagree on which key makes it.
  if (binding.key === '?') return event.key === '?'
  if (Boolean(binding.shift) !== event.shiftKey) return false
  return event.key.length === 1 ? event.key.toLowerCase() === binding.key : event.key === binding.key
}

/** The shortcut `event` triggers, or null. */
export function matchShortcut(event: KeyEventLike, mac = isMacPlatform()): ShortcutId | null {
  const typing = isTypingTarget(event.target)
  const arrowsTaken = event.key.startsWith('Arrow') && takesArrowKeys(event.target)
  for (const shortcut of SHORTCUTS) {
    if (shortcut.scope) continue
    if (typing && !shortcut.inInputs) continue
    if (arrowsTaken) continue
    if (shortcut.bindings.some((b) => matches(b, event, mac))) return shortcut.id
  }
  return null
}

/** The palette row (2 to 9) a key event runs, or null. Only meaningful while the palette is open. */
export function matchPaletteRow(event: KeyEventLike, mac = isMacPlatform()): number | null {
  for (const shortcut of SHORTCUTS) {
    if (shortcut.scope !== 'palette') continue
    if (shortcut.bindings.some((b) => matches(b, event, mac))) return Number(shortcut.id.slice('paletteRow'.length))
  }
  return null
}

const KEY_NAMES: Record<string, { mac: string; other: string; aria: string }> = {
  Delete: { mac: '⌦', other: 'Del', aria: 'Delete' },
  Backspace: { mac: '⌫', other: 'Backspace', aria: 'Backspace' },
  Escape: { mac: 'Esc', other: 'Esc', aria: 'Escape' },
  ArrowLeft: { mac: '←', other: '←', aria: 'ArrowLeft' },
  ArrowRight: { mac: '→', other: '→', aria: 'ArrowRight' },
  ArrowUp: { mac: '↑', other: '↑', aria: 'ArrowUp' },
  ArrowDown: { mac: '↓', other: '↓', aria: 'ArrowDown' },
}

/**
 * The keys of a binding as separate caps. On a Mac the order is Apple's (⌥ ⇧ ⌘ key, as in
 * the menu bar): ['⇧', '⌘', 'Z']. Elsewhere it is ['Ctrl', 'Alt', 'Shift', key].
 */
export function bindingKeys(binding: KeyBinding, mac = isMacPlatform()): string[] {
  const named = KEY_NAMES[binding.key]
  const key = named ? (mac ? named.mac : named.other) : binding.key.toUpperCase()
  if (binding.key === '?') return [key]
  const mod = binding.mod ? [mac ? '⌘' : 'Ctrl'] : []
  const alt = binding.alt ? [mac ? '⌥' : 'Alt'] : []
  const shift = binding.shift ? [mac ? '⇧' : 'Shift'] : []
  return mac ? [...alt, ...shift, ...mod, key] : [...mod, ...alt, ...shift, key]
}

/** A binding as one string: '⇧⌘Z' on a Mac, 'Ctrl+Shift+Z' elsewhere. */
export function formatBinding(binding: KeyBinding, mac = isMacPlatform()): string {
  return bindingKeys(binding, mac).join(mac ? '' : '+')
}

/** A tooltip naming the action and its first key, e.g. 'Undo (⌘Z)'. */
export function shortcutTitle(id: ShortcutId, label = getShortcut(id).label, mac = isMacPlatform()): string {
  return `${label} (${formatBinding(getShortcut(id).bindings[0], mac)})`
}

/** The aria-keyshortcuts value for a shortcut: every binding, space-separated. */
export function ariaKeyShortcuts(id: ShortcutId, mac = isMacPlatform()): string {
  return getShortcut(id)
    .bindings.map((b) => {
      if (b.key === '?') return 'Shift+?'
      const key = KEY_NAMES[b.key]?.aria ?? b.key.toUpperCase()
      return [
        ...(b.mod ? [mac ? 'Meta' : 'Control'] : []),
        ...(b.alt ? ['Alt'] : []),
        ...(b.shift ? ['Shift'] : []),
        key,
      ].join('+')
    })
    .join(' ')
}
