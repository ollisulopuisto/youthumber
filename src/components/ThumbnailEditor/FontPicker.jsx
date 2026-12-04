import { memo, useEffect, useRef, useState } from 'react'
import { closestWeight, findStudioFont, fontsByCategory } from '../../data/studioFonts'

const WEIGHT_BUTTONS = [
  { weight: 400, label: 'Regular' },
  { weight: 700, label: 'Bold' },
  { weight: 900, label: 'Black' },
]

/**
 * Headline font list, each name shown in its own font, plus the weights that font has.
 * Memoised: it only depends on the font, not on the sliders around it.
 */
const FontPicker = memo(function FontPicker({ fontFamily, fontWeight, onChange }) {
  const current = findStudioFont(fontFamily)
  const currentWeight = current ? closestWeight(current, fontWeight) : 700
  // Closed it is one line; open it is a short scrolling list, not the whole catalogue.
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  // Opening shows the current font, not the top of the list.
  useEffect(() => {
    if (!open) return
    const selected = listRef.current?.querySelector('[aria-selected="true"]')
    if (selected && typeof selected.scrollIntoView === 'function') selected.scrollIntoView({ block: 'center' })
  }, [open])

  const pickFont = (font) => {
    // Keep the weight if the new font has it; otherwise its nearest real one, so the
    // browser never has to fake a bold that isn't loaded.
    onChange({ fontFamily: font.family, fontWeight: String(closestWeight(font, fontWeight)) })
    setOpen(false)
    triggerRef.current?.focus()
  }

  const onListKeyDown = (e) => {
    if (e.key === 'Escape') {
      // Closes the list only: the page's Escape (deselect) stays quiet.
      e.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-2">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Font: ${fontFamily}`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded border border-gray-700 bg-gray-800 px-2.5 py-1.5 text-left text-sm text-gray-100 hover:bg-gray-750 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
        style={{ fontFamily: `"${fontFamily}"`, fontWeight: currentWeight }}
      >
        <span className="truncate">{fontFamily}</span>
        <span aria-hidden="true" className={`text-[10px] text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </button>
      {open && (
      <div
        ref={listRef}
        className="max-h-64 overflow-y-auto rounded border border-gray-700 bg-gray-950/90"
        role="listbox"
        aria-label="Font"
        onKeyDown={onListKeyDown}
      >
        {fontsByCategory().map((group) => (
          <div key={group.category}>
            <div className="sticky top-0 bg-gray-900 px-2 py-1 text-[11px] font-bold text-gray-500">
              {group.category}
            </div>
            {group.fonts.map((font) => {
              const selected = font.family === fontFamily
              return (
                <button
                  key={font.family}
                  role="option"
                  aria-selected={selected}
                  onClick={() => pickFont(font)}
                  className={`w-full text-left px-2 py-1 text-sm truncate transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500 ${
                    selected ? 'bg-accent-500/20 text-accent-200' : 'text-gray-200 hover:bg-gray-800'
                  }`}
                  style={{
                    fontFamily: `"${font.family}"`,
                    fontWeight: closestWeight(font, fontWeight),
                  }}
                >
                  {font.family}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      )}

      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Font weight">
        {WEIGHT_BUTTONS.map(({ weight, label }) => {
          const available = !current || current.weights.includes(weight)
          return (
            <button
              key={weight}
              onClick={() => onChange({ fontWeight: String(weight) })}
              disabled={!available}
              aria-pressed={currentWeight === weight}
              title={available ? undefined : `${fontFamily} has no ${label.toLowerCase()} weight`}
              className={`py-1 rounded text-[12px] transition-colors disabled:opacity-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500 ${
                currentWeight === weight
                  ? 'bg-accent-500 text-gray-950 font-bold'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}
              style={{ fontWeight: weight }}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
})

export default FontPicker
