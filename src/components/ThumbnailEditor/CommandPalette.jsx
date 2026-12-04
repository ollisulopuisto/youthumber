import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ariaKeyShortcuts, formatBinding, getShortcut, matchPaletteRow, matchShortcut } from '../../modules/shortcuts/shortcuts'
import { nextEnabledIndex, paletteCommands, searchCommands } from '../../modules/commands/commands'
import { ShortcutKeys } from './Kbd'

/**
 * Every command the editor has, found by typing part of its name. Opens with ⌘K or the
 * toolbar's button; Enter runs the highlighted command, Esc closes.
 */
function CommandPalette({ layerId, project, isEnabled, onRun, onClose }) {
  const inputRef = useRef(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const results = useMemo(
    () => searchCommands(paletteCommands(layerId, project), query),
    [layerId, project, query]
  )
  const highlighted = Math.min(active, Math.max(0, results.length - 1))

  useEffect(() => {
    // Hand focus back to whatever opened the palette, unless a command has taken it.
    const opener = document.activeElement
    inputRef.current?.focus()
    return () => {
      if (!document.activeElement || document.activeElement === document.body) {
        if (opener instanceof HTMLElement) opener.focus()
      }
    }
  }, [])

  // Keep the highlighted row in view when the arrows move past the list's edge.
  useEffect(() => {
    document.getElementById(`palette-option-${highlighted}`)?.scrollIntoView({ block: 'nearest' })
  }, [highlighted])

  const run = (command) => {
    if (isEnabled(command)) onRun(command)
  }

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return
    // The registry binds the physical digit (Option2 is @ on a Finnish keyboard). Cancel
    // before the input's default text insertion and the editor's window keys.
    const rowNumber = matchPaletteRow(e)
    if (rowNumber) {
      e.preventDefault()
      e.stopPropagation()
      const command = results[rowNumber - 1]
      if (!e.repeat && command) run(command)
      return
    }
    // Escape, Tab and the palette's own shortcut close it; the page's keys stay quiet while it's open.
    if (e.key === 'Escape' || e.key === 'Tab' || matchShortcut(e) === 'palette') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(nextEnabledIndex(results, highlighted, e.key === 'ArrowDown' ? 1 : -1, isEnabled))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[highlighted]) run(results[highlighted])
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-start justify-center px-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Find a command"
        className="w-full max-w-md bg-gray-900 border border-gray-700 rounded-xl shadow-2xl flex flex-col max-h-[70vh]"
        onClick={(e) => e.stopPropagation()}
        onKeyDownCapture={handleKeyDown}
      >
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-autocomplete="list"
          aria-activedescendant={results[highlighted] ? `palette-option-${highlighted}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          placeholder="Type a command…"
          className="w-full px-4 py-3 bg-transparent border-b border-gray-800 text-sm text-gray-100 placeholder-gray-500 outline-none"
        />
        <ul id="palette-list" role="listbox" aria-label="Commands" className="overflow-y-auto p-1.5">
          {results.map((command, index) => {
            const enabled = isEnabled(command)
            const isActive = index === highlighted
            return (
              <li
                key={command.id}
                id={`palette-option-${index}`}
                role="option"
                aria-selected={isActive}
                aria-disabled={!enabled}
                aria-keyshortcuts={[index === highlighted ? 'Enter' : '', index > 0 && index < 9 ? ariaKeyShortcuts(`paletteRow${index + 1}`) : '', command.shortcutId ? ariaKeyShortcuts(command.shortcutId) : ''].filter(Boolean).join(' ') || undefined}
                onMouseMove={() => setActive(index)}
                onClick={() => run(command)}
                className={`flex items-center justify-between gap-6 px-3 py-2 rounded-md text-xs cursor-pointer ${
                  isActive ? 'bg-gray-800 text-white' : 'text-gray-300'
                } ${!enabled ? 'opacity-40 cursor-not-allowed' : ''} ${command.danger ? 'text-red-300' : ''}`}
              >
                <span>{command.label}</span>
                <span className="flex items-center gap-2 text-gray-500 shrink-0">
                  {index < 9 && (
                    <kbd data-palette-row-key className="inline-flex items-center justify-center rounded-full border border-gray-500 px-2 py-0.5 tabular-nums text-[11px] text-gray-300">
                      {index === 0 ? 'Enter' : formatBinding(getShortcut(`paletteRow${index + 1}`).bindings[0], true)}
                    </kbd>
                  )}
                  {command.shortcutId && <ShortcutKeys id={command.shortcutId} small />}
                </span>
              </li>
            )
          })}
          {results.length === 0 && <li className="px-3 py-6 text-center text-xs text-gray-500">No command matches “{query}”.</li>}
        </ul>
      </div>
    </div>,
    document.body
  )
}

export default CommandPalette
