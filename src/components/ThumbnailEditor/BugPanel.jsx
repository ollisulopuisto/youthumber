import CropControls from './CropControls'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { t } from '../../i18n/i18n'

const BUTTON = 'text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong'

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

/** Properties of one bug (logo): size, opacity, flip, shadow. */
function BugPanel({ bug, onUpdate, onRemove, onDuplicate }) {
  const update = (changes) => onUpdate(bug.id, changes)
  const aspect = bug.width / (bug.height || 1)

  return (
    <div className="bg-surface-panel border border-line-subtle rounded-md p-(--pad-panel) flex flex-col gap-(--row-gap) text-sm text-ink">
      <div className="flex items-center justify-between border-b border-line-subtle pb-1.5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <img src={bug.imageUrl} alt="" className="w-8 h-8 object-contain shrink-0 rounded-sm bg-surface-raised" />
          <h3 className="font-semibold text-ink text-sm truncate">{bug.name}</h3>
        </div>
        <div className="flex gap-1 shrink-0">
          <button
            onClick={() => onDuplicate(bug.id)}
            className={BUTTON}
            {...commandProps('duplicate')}
          >
            {buttonText(t('cmd.duplicate'))}
          </button>
          <button
            onClick={() => onRemove(bug.id)}
            {...commandProps('delete')}
            className="text-xs px-2 py-1 rounded-sm bg-surface-panel text-ink border border-line-strong hover:text-danger-text hover:border-danger hover:bg-danger-subtle"
          >
            {buttonText(t('cmd.delete'))}
          </button>
        </div>
      </div>

      <Slider
        label={t('common.size')}
        value={bug.width}
        min={30}
        max={600}
        step={5}
        format={(v) => `${v}px`}
        onChange={(width) => update({ width, height: Math.round(width / aspect) })}
      />
      <Slider
        label={t('common.opacity')}
        value={bug.opacity}
        min={0.1}
        max={1}
        step={0.05}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(opacity) => update({ opacity })}
      />
      <Slider
        label={t('layer.rotate')}
        value={bug.rotation}
        min={-180}
        max={180}
        step={1}
        format={(v) => `${v}°`}
        onChange={(rotation) => update({ rotation })}
      />

      <CropControls crop={bug.crop} onChange={(crop) => update({ crop })} />

      <div className="flex items-center gap-3">
        <button onClick={() => update({ flipX: !bug.flipX })} {...commandProps('flip')} className={BUTTON}>
          {buttonText(t('layer.flip'))}
        </button>
        <label className="flex items-center gap-2 text-sm text-ink-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={bug.shadow}
            onChange={(e) => update({ shadow: e.target.checked })}
            className="accent-accent"
          />
          {t('common.dropShadow')}
        </label>
      </div>
    </div>
  )
}

export default BugPanel
