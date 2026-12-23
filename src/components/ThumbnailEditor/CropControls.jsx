import { setCropEdge } from '../../modules/thumbnail/imageCrop'
import { buttonText } from '../../modules/commands/buttonText'

const EDGES = [
  ['left', 'Left'],
  ['top', 'Top'],
  ['right', 'Right'],
  ['bottom', 'Bottom'],
]

/** Four edge sliders (percent trimmed away) and a reset. `crop` is undefined when nothing is trimmed. */
function CropControls({ crop, onChange }) {
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label="Crop">
      <div className="flex items-center justify-between text-sm">
        <span className="text-ink-secondary">Crop</span>
        <button
          type="button"
          disabled={!crop}
          onClick={() => onChange(undefined)}
          className="text-xs px-2 py-0.5 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong disabled:opacity-40"
        >
          {buttonText('Reset crop')}
        </button>
      </div>
      {EDGES.map(([edge, label]) => {
        const percent = Math.round((crop?.[edge] ?? 0) * 100)
        return (
          <label key={edge} className="flex items-center gap-2 text-xs text-ink-secondary">
            <span className="w-12 shrink-0">{label}</span>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={percent}
              aria-label={`Crop ${label.toLowerCase()}`}
              onChange={(e) => onChange(setCropEdge(crop, edge, Number(e.target.value) / 100))}
              className="flex-1 accent-accent"
            />
            <span className="tabular-nums w-9 text-right text-ink-secondary">{percent}%</span>
          </label>
        )
      })}
    </div>
  )
}

export default CropControls
