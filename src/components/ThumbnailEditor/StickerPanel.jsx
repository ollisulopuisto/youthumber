import { findElement } from '../../data/elements'
import { LOUD_COLORS } from '../../modules/thumbnail/textEffects'
import ElementPreview from './ElementPreview'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'

function ColorRow({ label, value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 text-xs text-ink-secondary shrink-0">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`${label} colour`}
        className="w-6 h-6 rounded-sm border border-line cursor-pointer bg-transparent shrink-0"
      />
      <div className="flex flex-wrap gap-1">
        {[...LOUD_COLORS, '#111111'].map((hex) => (
          <button
            key={hex}
            onClick={() => onChange(hex)}
            style={{ backgroundColor: hex }}
            className="w-3.5 h-3.5 rounded-xs border border-line hover:scale-110 transition-transform"
            aria-label={`${label} colour: ${hex}`}
          />
        ))}
      </div>
    </div>
  )
}

function Slider({ label, value, min, max, step, format, onChange }) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink-secondary">
      <span className="w-14 shrink-0">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 accent-accent"
      />
      <span className="tabular-nums w-10 text-right text-ink-secondary">{format(value)}</span>
    </label>
  )
}

const BUTTON = 'text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong'

/** Properties of one placed element: colours, text, line weight, sticker border, shadow, placement. */
function StickerPanel({ project, sticker, onUpdate, onRemove, onDuplicate, onFit, onBehindText }) {
  const spec = findElement(sticker.elementId)
  if (!spec) return null
  const hasLabel = spec.parts.some((p) => p.label)
  const hasStrokes = spec.parts.some((p) => p.stroke && p.width)
  const order = project.layerOrder
  const isBehindText = order.indexOf(sticker.id) < order.indexOf('text')
  const update = (changes) => onUpdate(sticker.id, changes)

  return (
    <div className="bg-surface-panel border border-line-subtle rounded-md p-3.5 flex flex-col gap-2.5 text-sm text-ink">
      <div className="flex items-center justify-between border-b border-line-subtle pb-1.5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 shrink-0">
            <ElementPreview elementId={spec.id} colors={sticker.colors} text={sticker.text} />
          </div>
          <h3 className="font-semibold text-ink text-sm truncate">{spec.name}</h3>
        </div>
        <div className="flex gap-1 shrink-0">
          <button
            onClick={() => onDuplicate(sticker.id)}
            className={BUTTON}
            {...commandProps('duplicate')}
          >
            {buttonText('Duplicate')}
          </button>
          <button
            onClick={() => onRemove(sticker.id)}
            {...commandProps('delete')}
            className="text-xs px-2 py-1 rounded-sm bg-surface-panel text-ink border border-line-strong hover:text-danger-text hover:border-danger hover:bg-danger-subtle"
          >
            {buttonText('Delete')}
          </button>
        </div>
      </div>

      {/* How it sits with the headline */}
      <div className="flex flex-wrap gap-1.5">
        {spec.fit && (
          <button onClick={() => onFit(sticker.id)} {...commandProps('fitToHeadline')} className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong">
            {buttonText('Fit to headline')}
          </button>
        )}
        <div className="flex rounded-sm border border-line overflow-hidden text-xs" role="group" aria-label="Order">
          {[
            { behind: true, label: 'Behind text' },
            { behind: false, label: 'In front' },
          ].map((option) => (
            <button
              key={buttonText(option.label)}
              onClick={() => onBehindText(sticker.id, option.behind)}
              {...commandProps(option.behind ? 'behindText' : 'inFrontOfText')}
              aria-pressed={isBehindText === option.behind}
              className={`px-2 py-1 ${
                isBehindText === option.behind ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink' : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
              }`}
            >
              {buttonText(option.label)}
            </button>
          ))}
        </div>
        <button onClick={() => update({ flipX: !sticker.flipX })} {...commandProps('flip')} className={BUTTON}>
          {buttonText('↔ Flip')}
        </button>
      </div>

      {hasLabel && (
        <label className="flex items-center gap-2 text-xs text-ink-secondary">
          <span className="w-14 shrink-0">Text</span>
          <input
            type="text"
            value={sticker.text ?? spec.text ?? ''}
            onChange={(e) => update({ text: e.target.value })}
            className="flex-1 bg-surface-sunken border border-line rounded-sm px-2 py-1 text-sm text-ink"
          />
        </label>
      )}

      <ColorRow label="Colour" value={sticker.colors.primary} onChange={(primary) => update({ colors: { primary } })} />
      <ColorRow label="Accent" value={sticker.colors.accent} onChange={(accent) => update({ colors: { accent } })} />

      {hasStrokes && (
        <Slider
          label="Line"
          value={sticker.lineWeight}
          min={0.3}
          max={3}
          step={0.1}
          format={(v) => `${v.toFixed(1)}×`}
          onChange={(lineWeight) => update({ lineWeight })}
        />
      )}
      <Slider
        label="Opacity"
        value={sticker.opacity}
        min={0.1}
        max={1}
        step={0.05}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(opacity) => update({ opacity })}
      />

      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Slider
            label="Border"
            value={sticker.outline}
            min={0}
            max={16}
            step={1}
            format={(v) => `${v}px`}
            onChange={(outline) => update({ outline })}
          />
        </div>
        <input
          type="color"
          value={sticker.outlineColor}
          onChange={(e) => update({ outlineColor: e.target.value })}
          aria-label="Border colour"
          className="w-6 h-6 rounded-sm border border-line cursor-pointer bg-transparent shrink-0"
        />
      </div>

      <label className="flex items-center gap-2 text-sm text-ink-secondary cursor-pointer">
        <input
          type="checkbox"
          checked={sticker.shadow}
          onChange={(e) => update({ shadow: e.target.checked })}
          className="accent-accent"
        />
        Drop shadow
      </label>
    </div>
  )
}

export default StickerPanel
