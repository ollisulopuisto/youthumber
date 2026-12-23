import {
  DECOR_ELEMENTS,
  DECOR_POSITIONS,
  decorElement,
  randomDecor,
} from '../../modules/thumbnail/decor'
import { LOUD_COLORS, newSplashSeed } from '../../modules/thumbnail/textEffects'
import { buttonText } from '../../modules/commands/buttonText'
import { t } from '../../i18n/i18n'

/** Properties for the Graphics layer: which decorations are on, and each one's colour and place. */
function DecorPanel({ decor, onUpdateDecor }) {
  const current = decor ?? { visible: true, seed: 1, elements: {} }
  const setElement = (id, changes) => onUpdateDecor({ elements: { [id]: changes } })

  return (
    <div className="bg-surface-panel border border-line-subtle rounded-md p-(--pad-panel) flex flex-col gap-(--row-gap) text-sm text-ink">
      <div className="flex items-center justify-between border-b border-line-subtle pb-1.5">
        <h3 className="font-semibold text-ink text-sm">{t('common.graphics')}</h3>
        <div className="flex gap-1.5">
          <button
            onClick={() => onUpdateDecor({ seed: newSplashSeed() })}
            className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
            title={t('decor.shuffleHint')}
          >
            {buttonText(t('common.shuffle'))}
          </button>
          <button
            onClick={() => onUpdateDecor(randomDecor(LOUD_COLORS))}
            className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
            title={t('decor.surpriseHint')}
          >
            {buttonText(t('decor.surprise'))}
          </button>
        </div>
      </div>

      <p className="text-xs text-ink-tertiary -mt-1">
        {t('decor.help')}
      </p>

      {DECOR_ELEMENTS.map((spec) => {
        const element = decorElement(current, spec.id)
        const settings = element ?? { ...spec.defaults, ...(current.elements?.[spec.id] ?? {}) }
        return (
          <div key={spec.id} className="flex flex-col gap-1.5 border-t border-line-subtle pt-2">
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={!!element}
                onChange={(e) => setElement(spec.id, { on: e.target.checked })}
                className="accent-accent"
              />
              {spec.label}
            </label>
            {element && (
              <div className="flex flex-col gap-1.5 pl-5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={settings.color}
                    onChange={(e) => setElement(spec.id, { color: e.target.value })}
                    aria-label={t('common.colourOf', { name: spec.label })}
                    className="color-well rounded-sm border border-line cursor-pointer bg-transparent shrink-0"
                  />
                  <div className="flex flex-wrap gap-1">
                    {LOUD_COLORS.map((hex) => (
                      <button
                        key={hex}
                        onClick={() => setElement(spec.id, { color: hex })}
                        style={{ backgroundColor: hex }}
                        className="swatch w-3.5 h-3.5 rounded-xs border border-line hover:scale-110 transition-transform"
                        aria-label={t('common.colourOfHex', { name: spec.label, hex })}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex rounded-sm border border-line overflow-hidden text-xs" role="group" aria-label={t('common.positionOf', { name: spec.label })}>
                    {DECOR_POSITIONS.map((position) => (
                      <button
                        key={position.id}
                        onClick={() => setElement(spec.id, { position: position.id })}
                        aria-pressed={settings.position === position.id}
                        className={`px-2 py-0.5 ${
                          settings.position === position.id
                            ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink'
                            : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
                        }`}
                      >
                        {buttonText(position.label)}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={settings.opacity}
                    onChange={(e) => setElement(spec.id, { opacity: Number(e.target.value) })}
                    aria-label={t('common.opacityOf', { name: spec.label })}
                    className="flex-1 accent-accent"
                  />
                  <span className="tabular-nums w-8 text-right text-xs text-ink-secondary">
                    {Math.round(settings.opacity * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default DecorPanel
