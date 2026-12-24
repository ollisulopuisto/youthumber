/**
 * The macOS menu bar, drawn natively by the desktop app. The spec mirrors SHORTCUTS:
 * choosing a native item runs the same command the toolbar buttons and keyboard
 * shortcuts use, through the __youthumberNativeRun bridge the App component registers.
 * Cut/Copy/Paste/Select All carry the edit.* ids the Python side swaps for pywebview's
 * real clipboard items (a text field needs those); the Window items are OS actions
 * AppKit resolves itself. In a plain browser tab there is no pywebview and no bar.
 */
import { formatBinding, getShortcut } from '../modules/shortcuts/shortcuts'
import { commandForId } from '../modules/commands/commands'
import { buttonText } from '../modules/commands/buttonText'
import { onLanguageChange, t } from '../i18n/i18n'

/** The bar exists only on a Mac. */
const menuText = (text) => buttonText(text, true)

/** A binding as it appears in a menu: the same text the tooltips show on a Mac (⌘S, ⇧⌘Z). Display only. */
function keyHint(binding) {
  return binding ? formatBinding(binding, true) : ''
}

function commandItem(shortcutId, label) {
  const shortcut = getShortcut(shortcutId)
  return {
    kind: 'item',
    id: shortcutId,
    label: menuText(label || shortcut.label),
    keys: keyHint(shortcut.bindings[0]),
    enabled: true,
  }
}

function clipboardItem(id, label, keys) {
  return { kind: 'item', id, label, keys, enabled: true }
}

/** A command with no keyboard shortcut: the menu is where it can be found. */
function commandOnlyItem(id) {
  return { kind: 'item', id, label: menuText(commandForId(id)?.label ?? id), keys: '', enabled: true }
}

/**
 * The menu spec sent to the desktop app. Every command appears exactly once,
 * with the same key hint the tooltips show; selection commands are always
 * enabled and no-op when nothing is selected, like pressing the key without
 * a selection. The nudge commands are left out on purpose: an arrow key
 * carries a direction, a menu item cannot. Item ids are the command ids the
 * App runs through __youthumberNativeRun (ShortcutId where one exists).
 */
export function buildNativeMenuSpec() {
  return [
    // The Mac's own place for settings: the native side puts these in the application menu.
    { id: 'app', label: t('menu.app'), items: [commandItem('settings')] },
    {
      id: 'file',
      label: t('menu.file'),
      items: [
        commandItem('newProject'),
        commandItem('projects'),
        commandOnlyItem('importVideo'),
        commandItem('save'),
        commandItem('export'),
        { kind: 'separator' },
        // AppKit runs window.* items itself and shows the real key (⌘W here).
        { kind: 'item', id: 'window.close', label: menuText(t('menu.window.close')), keys: '', enabled: true },
      ],
    },
    {
      id: 'edit',
      label: t('menu.edit'),
      items: [
        commandItem('undo'),
        commandItem('redo'),
        { kind: 'separator' },
        clipboardItem('edit.cut', t('menu.cut'), '⌘X'),
        clipboardItem('edit.copy', t('menu.copy'), '⌘C'),
        clipboardItem('edit.paste', t('menu.paste'), '⌘V'),
        clipboardItem('edit.select_all', menuText(t('menu.selectAll')), '⌘A'),
        { kind: 'separator' },
        commandItem('duplicate'),
        commandItem('delete'),
        commandItem('deselect'),
      ],
    },
    {
      id: 'object',
      label: t('menu.object'),
      items: [
        commandOnlyItem('addText'),
        commandOnlyItem('addElement'),
        { kind: 'separator' },
        commandOnlyItem('editText'),
        commandOnlyItem('autoFrame'),
        commandOnlyItem('removeBackground'),
        commandOnlyItem('fitToHeadline'),
        commandOnlyItem('fitInside'),
        { kind: 'separator' },
        commandOnlyItem('flip'),
        commandOnlyItem('resetPosition'),
        commandOnlyItem('resetMask'),
        { kind: 'separator' },
        commandOnlyItem('properties'),
      ],
    },
    {
      id: 'arrange',
      label: t('menu.arrange'),
      items: [
        commandItem('bringForward'),
        commandItem('sendBackward'),
        { kind: 'separator' },
        commandOnlyItem('behindText'),
        commandOnlyItem('inFrontOfText'),
      ],
    },
    {
      id: 'view',
      label: t('menu.view'),
      items: [commandOnlyItem('toggleOrientation'), commandOnlyItem('matchHeadSizes'), commandOnlyItem('safeAreas'), commandOnlyItem('checkPicture'), commandItem('palette')],
    },
    {
      id: 'window',
      label: t('menu.window'),
      items: [
        // AppKit runs these through the responder chain and shows its own keys.
        { kind: 'item', id: 'window.minimize', label: menuText(t('menu.window.minimize')), keys: '', enabled: true },
      ],
    },
    {
      id: 'help',
      label: t('menu.help'),
      items: [commandItem('help')],
    },
  ]
}

/**
 * Hands the spec to the desktop app. Returns true when native menus were drawn;
 * false in a browser tab or when the native side declined, so callers can keep
 * their in-page affordances.
 */
export async function installNativeMenus() {
  const setNativeMenu = typeof window !== 'undefined' ? window.pywebview?.api?.set_native_menu : null
  if (!setNativeMenu) return false
  return !!(await setNativeMenu(buildNativeMenuSpec()))
}

/**
 * Installs the menus once the pywebview API exists: right away when the page loaded
 * after injection, or on the pywebviewready event when the editor mounted first.
 * The per-call guard keeps a late event from installing twice, and the native side
 * is idempotent besides. Returns a cleanup that stops the waiting.
 */
export function installNativeMenusWhenReady() {
  if (typeof window === 'undefined') return () => {}
  let started = false
  // A new language redraws the bar, once there is one.
  const stopFollowing = onLanguageChange(() => started && void installNativeMenus())
  const install = () => {
    if (started) return
    started = true
    void installNativeMenus()
  }
  if (window.pywebview?.api?.set_native_menu) {
    install()
    return stopFollowing
  }
  window.addEventListener('pywebviewready', install)
  return () => {
    stopFollowing()
    window.removeEventListener('pywebviewready', install)
  }
}
