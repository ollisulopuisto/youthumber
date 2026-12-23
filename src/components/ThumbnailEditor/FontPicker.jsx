import { memo, useEffect, useRef, useState } from 'react'
import { closestWeight, findStudioFont, fontsByCategory } from '../../data/studioFonts'
import { t, useLanguage } from '../../i18n/i18n'

const WEIGHT_BUTTONS = [
  { weight: 400, labelKey: 'font.regular' },
  { weight: 700, labelKey: 'font.bold' },
  { weight: 900, labelKey: 'font.black' },
]

/**
 * Headline font list, each name shown in its own font, plus the weights that font has.
 * Memoised: it only depends on the font, not on the sliders around it.
 */
const FontPicker = memo(function FontPicker({ fontFamily, fontWeight, onChange }) {
  useLanguage() // memoised, so it asks for the words itself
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
        aria-label={t('font.current', { font: fontFamily })}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-sm border border-line bg-surface-raised px-2.5 py-1.5 text-left text-md text-ink hover:bg-surface-hover"
        style={{ fontFamily: `"${fontFamily}"`, fontWeight: currentWeight }}
      >
        <span className="truncate">{fontFamily}</span>
        <span aria-hidden="true" className={`text-xs text-ink-secondary transition-transform ${open ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </button>
      {open && (
      <div
        ref={listRef}
        className="max-h-64 overflow-y-auto rounded-sm border border-line bg-surface-sunken"
        role="listbox"
        aria-label={t('common.font')}
        onKeyDown={onListKeyDown}
      >
        {fontsByCategory().map((group) => (
          <div key={group.category}>
            <div className="sticky top-0 bg-surface-panel px-2 py-1 text-xs font-semibold text-ink-tertiary">
              {t(`fontGroup.${group.category}`)}
            </div>
            {group.fonts.map((font) => {
              const selected = font.family === fontFamily
              return (
                <button
                  key={font.family}
                  role="option"
                  aria-selected={selected}
                  onClick={() => pickFont(font)}
                  className={`w-full text-left px-2 py-1 text-md truncate transition-colors ${
                    selected ? 'bg-accent-subtle text-accent-text' : 'text-ink hover:bg-surface-hover'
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

      <div className="grid grid-cols-3 gap-1" role="group" aria-label={t('font.weight')}>
        {WEIGHT_BUTTONS.map(({ weight, labelKey }) => {
          const available = !current || current.weights.includes(weight)
          return (
            <button
              key={weight}
              onClick={() => onChange({ fontWeight: String(weight) })}
              disabled={!available}
              aria-pressed={currentWeight === weight}
              title={available ? undefined : t('font.noWeight', { font: fontFamily, weight: t(labelKey) })}
              className={`py-1 rounded-sm text-sm transition-colors disabled:opacity-30 ${
                currentWeight === weight
                  ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink'
                  : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
              }`}
              style={{ fontWeight: weight }}
            >
              {t(labelKey)}
            </button>
          )
        })}
      </div>
    </div>
  )
})

export default FontPicker
