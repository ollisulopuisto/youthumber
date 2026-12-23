import CropControls from './CropControls'
import AngleField from './AngleField'
import { useCallback } from 'react'
import { backgroundGradientPresets } from '../../data/backgroundGradients'
import { speakerLabel } from '../../modules/thumbnail/thumbnailState'
import { cssGradient } from '../../modules/thumbnail/backgroundRender'
import FontPicker from './FontPicker'
import TexturePicker from './TexturePicker'
import DecorPanel from './DecorPanel'
import BugPanel from './BugPanel'
import StickerPanel from './StickerPanel'
import Kbd from './Kbd'
import { TEXT_LOOKS } from '../../data/textLooks'
import {
  ACCENT_LINE_MODES,
  ACCENT_STYLES,
  LOUD_COLORS,
  SPLASH_STYLES,
  newSplashSeed,
} from '../../modules/thumbnail/textEffects'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { t } from '../../i18n/i18n'

// "Blurred speaker photo" background: enough blur to read as a soft studio backdrop,
// darkened so the cutouts and headline stand out. Starting points; both are sliders.
const STUDIO_BLUR_PX = 16
const STUDIO_DARKEN = 0.35
// Textures need a dark base and a bright accent: light-based ones (halo, bokeh,
// sunbeams) were invisible when they inherited two dark gradient colours.
const DEFAULT_TEXTURE_COLORS = ['#0F172A', '#F59E0B']

function LoudSwatches({ onPick, label }) {
  return (
    <div className="flex flex-wrap gap-1 mt-1.5" role="group" aria-label={label}>
      {LOUD_COLORS.map((hex) => (
        <button
          key={hex}
          onClick={() => onPick(hex)}
          style={{ backgroundColor: hex }}
          className="swatch w-4 h-4 rounded-xs border border-line hover:scale-110 transition-transform"
          title={hex}
          aria-label={`${label}: ${hex}`}
        />
      ))}
    </div>
  )
}

function ColorInput({ value, onChange, label }) {
  return (
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className="color-well rounded-sm border border-line cursor-pointer bg-transparent shrink-0"
    />
  )
}

function Slider({ label, value, min, max, step = 1, unit = '', onChange }) {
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
      <span className="tabular-nums w-10 text-right text-ink-secondary">
        {value}
        {unit}
      </span>
    </label>
  )
}

function SegmentedButtons({ options, value, onChange, label }) {
  return (
    <div className="grid grid-cols-4 gap-1" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          onClick={() => onChange(option.id)}
          aria-pressed={value === option.id}
          className={`py-1 rounded-sm text-center text-xs font-medium transition-colors ${
            value === option.id
              ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink'
              : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
          }`}
        >
          {buttonText(option.label)}
        </button>
      ))}
    </div>
  )
}

function SectionTitle({ children }) {
  return (
    <h4 className="border-t border-line-subtle pt-2.5 font-semibold text-ink text-xs">
      {children}
    </h4>
  )
}

function PropertiesPanel({
  selectedLayer,
  project,
  onUpdateText: updateAnyText,
  onUpdateBug,
  onRemoveBug,
  onDuplicateBug,
  onDuplicateText,
  onRemoveText,
  onUpdateSpeakerTransform,
  onSetSpeakerCrop,
  onUpdateBackground,
  onResetSpeakerTransform,
  onUpdateSpeakerMaskOptions,
  onUpdateDecor,
  onUpdateSticker,
  onRemoveSticker,
  onDuplicateSticker,
  onFitSticker,
  onStickerBehindText,
}) {
  // Stable per selection, so the memoised font list doesn't re-render on every edit.
  const updateSelectedText = useCallback(
    (updates) => updateAnyText(updates, selectedLayer),
    [updateAnyText, selectedLayer]
  )

  if (!selectedLayer) {
    return (
      <div className="bg-surface-panel border border-line-subtle rounded-md p-4 flex flex-col items-center justify-center text-center text-ink-tertiary text-sm h-full">
        <p className="font-medium text-ink-secondary">{t('props.none')}</p>
        <p className="text-sm mt-1 text-ink-tertiary">
          {t('props.noneHelp')}
        </p>
        <p className="text-sm mt-2 text-ink-tertiary">
          {t('shortcuts.helpBefore')} <Kbd>?</Kbd> {t('props.noneKeys')}.
        </p>
      </div>
    )
  }

  const sticker = project.stickers?.find((s) => s.id === selectedLayer)
  if (sticker) {
    return (
      <StickerPanel
        project={project}
        sticker={sticker}
        onUpdate={onUpdateSticker}
        onRemove={onRemoveSticker}
        onDuplicate={onDuplicateSticker}
        onFit={onFitSticker}
        onBehindText={onStickerBehindText}
      />
    )
  }

  if (selectedLayer === 'decor') {
    return <DecorPanel decor={project.decor} onUpdateDecor={onUpdateDecor} />
  }

  const bug = project.bugs?.find((b) => b.id === selectedLayer)
  if (bug) {
    return (
      <BugPanel
        bug={bug}
        onUpdate={onUpdateBug}
        onRemove={onRemoveBug}
        onDuplicate={onDuplicateBug}
      />
    )
  }

  // 1. Text (the headline, or an extra text block)
  const extraText = project.textLayers?.find((t) => t.id === selectedLayer)
  if (selectedLayer === 'text' || extraText) {
    const textState = extraText ?? project.text
    const onUpdateText = extraText ? updateSelectedText : updateAnyText
    return (
      <div className="bg-surface-panel border border-line-subtle rounded-md p-(--pad-panel) flex flex-col gap-(--row-gap) text-sm text-ink">
        <div className="flex items-center justify-between border-b border-line-subtle pb-1.5">
          <h3 className="font-semibold text-ink text-sm">
            {t('common.text')}
          </h3>
          {extraText ? (
            <div className="flex gap-1">
              <button
                onClick={() => onDuplicateText(extraText.id)}
                {...commandProps('duplicate')}
                className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
              >
                {buttonText(t('cmd.duplicate'))}
              </button>
              <button
                onClick={() => onRemoveText(extraText.id)}
                {...commandProps('delete')}
                className="text-xs px-2 py-1 rounded-sm bg-surface-panel text-ink border border-line-strong hover:text-danger-text hover:border-danger hover:bg-danger-subtle"
              >
                {buttonText(t('cmd.delete'))}
              </button>
            </div>
          ) : (
            <button
              onClick={() => onDuplicateText('text')}
              {...commandProps('duplicate')}
              className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
            >
              {buttonText(t('cmd.duplicate'))}
            </button>
          )}
        </div>

        {/* Text Input */}
        <div>
          <label className="block text-sm font-medium text-ink-secondary mb-1">{extraText ? t('props.textContent') : t('props.headlineContent')}</label>
          <textarea
            rows={2}
            value={textState.text}
            onChange={(e) => onUpdateText({ text: e.target.value })}
            className="w-full bg-surface-sunken border border-line rounded-sm p-2 text-ink font-medium resize-none text-sm"
          />
        </div>

        {/* Font */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1">{t('common.font')}</label>
          <FontPicker
            fontFamily={textState.fontFamily}
            fontWeight={textState.fontWeight}
            onChange={onUpdateText}
          />
        </div>

        {/* Size */}
        <div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">
              {t('props.sizePx', { size: textState.fontSize })}
            </label>
            <input
              type="range"
              min={24}
              max={120}
              value={textState.fontSize}
              onChange={(e) => onUpdateText({ fontSize: Number(e.target.value) })}
              className="w-full accent-accent"
            />
          </div>
        </div>

        {/* Line spacing */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1">
            {t('props.lineSpacingValue', { percent: Math.round((textState.lineHeight ?? 1.16) * 100) })}
          </label>
          <input
            type="range"
            min={0.6}
            max={2}
            step={0.05}
            value={textState.lineHeight ?? 1.16}
            onChange={(e) => onUpdateText({ lineHeight: Number(e.target.value) })}
            className="w-full accent-accent"
            aria-label={t('props.lineSpacing')}
          />
        </div>

        {/* Text Alignment */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1">{t('props.alignment')}</label>
          <div className="grid grid-cols-3 gap-1">
            {['left', 'center', 'right'].map((align) => (
              <button
                key={t(`props.align.${align}`)}
                onClick={() => onUpdateText({ textAlign: align })}
                className={`py-1 rounded-sm text-center font-medium transition-colors ${
                  textState.textAlign === align
                    ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink'
                    : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
                }`}
              >
                {t(`props.align.${align}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Look presets */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1">{t('props.look')}</label>
          <div className="grid grid-cols-3 gap-1">
            {TEXT_LOOKS.map((look) => (
              <button
                key={look.id}
                onClick={() => onUpdateText({ ...look.style, splashSeed: newSplashSeed() })}
                className="py-1 rounded-sm bg-surface-panel text-ink hover:bg-surface-hover text-xs font-medium"
              >
                {buttonText(look.name)}
              </button>
            ))}
          </div>
        </div>

        {/* Fill color & Stroke */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">{t('props.fill')}</label>
            <div className="flex items-center gap-1.5">
              <ColorInput
                value={textState.fillColor}
                onChange={(fillColor) => onUpdateText({ fillColor })}
                label={t('props.fill')}
              />
              {textState.fillGradient && (
                <ColorInput
                  value={textState.fillColor2 || '#FF9F00'}
                  onChange={(fillColor2) => onUpdateText({ fillColor2 })}
                  label={t('props.gradientBottom')}
                />
              )}
              <label className="flex items-center gap-1 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!textState.fillGradient}
                  onChange={(e) =>
                    onUpdateText({
                      fillGradient: e.target.checked,
                      fillColor2: textState.fillColor2 || '#FF9F00',
                    })
                  }
                  className="accent-accent"
                />
                {t('props.fade')}
              </label>
            </div>
            <LoudSwatches label={t('props.fill')} onPick={(fillColor) => onUpdateText({ fillColor })} />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">
              {t('props.outlinePx', { size: textState.strokeWidth || 0 })}
            </label>
            <div className="flex items-center gap-1.5">
              <ColorInput
                value={textState.strokeColor || '#000000'}
                onChange={(strokeColor) => onUpdateText({ strokeColor })}
                label={t('props.outlineColour')}
              />
              <input
                type="range"
                min={0}
                max={15}
                value={textState.strokeWidth || 0}
                onChange={(e) => onUpdateText({ strokeWidth: Number(e.target.value) })}
                className="w-full accent-accent"
              />
            </div>
          </div>
        </div>

        {/* Accent lines */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-medium text-ink-secondary">{t('props.accentLines')}</label>
            <ColorInput
              value={textState.accentColor || '#FFE600'}
              onChange={(accentColor) => onUpdateText({ accentColor })}
              label={t('common.accentColour')}
            />
          </div>
          <SegmentedButtons
            label={t('props.accentLines')}
            options={ACCENT_LINE_MODES}
            value={textState.accentLines || 'none'}
            onChange={(accentLines) =>
              onUpdateText({ accentLines, accentColor: textState.accentColor || '#FFE600' })
            }
          />
          <LoudSwatches label={t('common.accentColour')} onPick={(accentColor) => onUpdateText({ accentColor })} />
          {textState.accentLines && textState.accentLines !== 'none' && (
            <div className="flex items-center gap-2 mt-1.5">
              <div className="flex rounded-sm border border-line overflow-hidden text-xs" role="group" aria-label={t('props.accentStyle')}>
                {ACCENT_STYLES.map((style) => (
                  <button
                    key={style.id}
                    onClick={() => onUpdateText({ accentStyle: style.id })}
                    aria-pressed={(textState.accentStyle || 'color') === style.id}
                    className={`px-2 py-0.5 ${
                      (textState.accentStyle || 'color') === style.id
                        ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink'
                        : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
                    }`}
                  >
                    {buttonText(style.label)}
                  </button>
                ))}
              </div>
              {textState.accentStyle === 'box' && (
                <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
                  {t('props.textOnBar')}
                  <ColorInput
                    value={textState.accentTextColor || '#000000'}
                    onChange={(accentTextColor) => onUpdateText({ accentTextColor })}
                    label={t('props.textOnBarColour')}
                  />
                </label>
              )}
            </div>
          )}
        </div>

        {/* Shadow */}
        <Slider
          label={t('props.shadow')}
          value={textState.shadowBlur || 0}
          min={0}
          max={30}
          unit="px"
          onChange={(shadowBlur) => onUpdateText({ shadowBlur })}
        />

        {/* Slant & tilt */}
        <SectionTitle>{t('props.slantTilt')}</SectionTitle>
        <Slider
          label={t('props.slant')}
          value={textState.slant || 0}
          min={-30}
          max={30}
          unit="°"
          onChange={(slant) => onUpdateText({ slant })}
        />
        <Slider
          label={t('props.tilt')}
          value={textState.transform.rotation || 0}
          min={-20}
          max={20}
          unit="°"
          onChange={(rotation) => onUpdateText({ transform: { rotation } })}
        />

        {/* 3D */}
        <SectionTitle>{t('props.depth3d')}</SectionTitle>
        <div className="flex items-center gap-2">
          <ColorInput
            value={textState.extrudeColor || '#000000'}
            onChange={(extrudeColor) => onUpdateText({ extrudeColor })}
            label={t('props.sideColour')}
          />
          <div className="flex-1 flex flex-col gap-1">
            <Slider
              label={t('props.depth')}
              value={textState.extrudeDepth || 0}
              min={0}
              max={30}
              unit="px"
              onChange={(extrudeDepth) => onUpdateText({ extrudeDepth })}
            />
            <Slider
              label={t('props.direction')}
              value={textState.extrudeAngle ?? 45}
              min={0}
              max={359}
              unit="°"
              onChange={(extrudeAngle) => onUpdateText({ extrudeAngle })}
            />
          </div>
        </div>

        {/* Splash */}
        <SectionTitle>{t('props.splash')}</SectionTitle>
        <SegmentedButtons
          label={t('props.splashShape')}
          options={SPLASH_STYLES}
          value={textState.splashStyle || 'none'}
          onChange={(splashStyle) =>
            onUpdateText({ splashStyle, splashSeed: textState.splashSeed || newSplashSeed() })
          }
        />
        {textState.splashStyle && textState.splashStyle !== 'none' && (
          <>
            <div className="flex items-center gap-2">
              <ColorInput
                value={textState.splashColor || '#FF1F6B'}
                onChange={(splashColor) => onUpdateText({ splashColor })}
                label={t('props.splashColour')}
              />
              <div className="flex-1">
                <Slider
                  label={t('common.size')}
                  value={textState.splashSize ?? 1.15}
                  min={0.6}
                  max={2}
                  step={0.05}
                  unit="×"
                  onChange={(splashSize) => onUpdateText({ splashSize })}
                />
              </div>
              <button
                onClick={() => onUpdateText({ splashSeed: newSplashSeed() })}
                className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
                title={t('props.splashShuffle')}
              >
                {buttonText(t('common.shuffle'))}
              </button>
            </div>
            <LoudSwatches label={t('props.splashColour')} onPick={(splashColor) => onUpdateText({ splashColor })} />
          </>
        )}
      </div>
    )
  }

  // 2. Speaker Properties
  const speaker = project.speakers.find((s) => s.id === selectedLayer)
  if (speaker) {
    const transform = speaker.transform

    return (
      <div className="bg-surface-panel border border-line-subtle rounded-md p-(--pad-panel) flex flex-col gap-(--row-gap) text-sm text-ink">
        <div className="flex items-center justify-between border-b border-line-subtle pb-1.5">
          <h3 className="font-semibold text-ink text-sm">
            {speakerLabel(project, speaker.id)}
          </h3>
          <button
            onClick={() => onResetSpeakerTransform(selectedLayer)}
            {...commandProps('resetPosition')}
            className="text-xs text-ink-secondary hover:text-ink underline"
          >
            {buttonText(t('cmd.resetPosition'))}
          </button>
        </div>

        {/* Scale Slider */}
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-ink-secondary">{t('props.scale')}</span>
            <span className="tabular-nums text-ink">{transform.scaleX.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={0.2}
            max={2.5}
            step={0.05}
            value={transform.scaleX}
            onChange={(e) => {
              const val = Number(e.target.value)
              onUpdateSpeakerTransform(selectedLayer, { scaleX: val, scaleY: val })
            }}
            className="w-full accent-accent"
          />
        </div>

        {/* Rotation Slider */}
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-ink-secondary">{t('props.rotation')}</span>
            <span className="tabular-nums text-ink">{transform.rotation}°</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={transform.rotation}
              aria-label={t('props.rotation')}
              onChange={(e) =>
                onUpdateSpeakerTransform(selectedLayer, { rotation: Number(e.target.value) })
              }
              className="flex-1 accent-accent"
            />
            <AngleField
              label={t('props.rotationDegrees')}
              value={transform.rotation}
              onChange={(rotation) => onUpdateSpeakerTransform(selectedLayer, { rotation })}
            />
          </div>
        </div>

        <CropControls
          crop={project.speakers.find((s) => s.id === selectedLayer)?.crop}
          onChange={(crop) => onSetSpeakerCrop?.(selectedLayer, crop)}
        />

        {/* Coordinates X, Y */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">{t('props.x')}</label>
            <input
              type="number"
              value={transform.x}
              onChange={(e) =>
                onUpdateSpeakerTransform(selectedLayer, { x: Number(e.target.value) })
              }
              className="w-full bg-surface-sunken border border-line rounded-sm px-2 py-1 text-sm text-ink tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">{t('props.y')}</label>
            <input
              type="number"
              value={transform.y}
              onChange={(e) =>
                onUpdateSpeakerTransform(selectedLayer, { y: Number(e.target.value) })
              }
              className="w-full bg-surface-sunken border border-line rounded-sm px-2 py-1 text-sm text-ink tabular-nums"
            />
          </div>
        </div>

        {/* Flip Horizontal */}
        <div>
          <button
            onClick={() =>
              onUpdateSpeakerTransform(selectedLayer, { flipX: !transform.flipX })
            }
            {...commandProps('flip')}
            className={`w-full py-1.5 rounded-sm font-medium border text-sm transition-colors flex items-center justify-center gap-1.5 ${
              transform.flipX
                ? 'bg-surface-active border-line-strong text-ink'
                : 'bg-surface-panel border-line-strong text-ink-secondary hover:bg-surface-hover'
            }`}
          >
            <span>{buttonText(t('props.flipHorizontally'))}</span>
          </button>
        </div>

        {/* Mask refinement Controls */}
        {(speaker.maskUrl || speaker.cutoutUrl) && (
          <div className="border-t border-line-subtle pt-2.5 mt-1 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-ink text-sm">
                {t('props.mask')}
              </h4>
              <button
                onClick={() =>
                  onUpdateSpeakerMaskOptions?.(selectedLayer, {
                    feather: 0,
                    threshold: 0,
                    opacity: 1,
                    invert: false,
                  })
                }
                {...commandProps('resetMask')}
                className="text-xs text-ink-secondary hover:text-ink underline"
              >
                {buttonText(t('cmd.resetMask'))}
              </button>
            </div>

            {speaker.objectsMaskUrl && (
              <label className="flex items-center gap-2 text-sm text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!speaker.maskOptions?.keepObjects}
                  onChange={(e) =>
                    onUpdateSpeakerMaskOptions?.(selectedLayer, { keepObjects: e.target.checked })
                  }
                  className="accent-accent"
                />
                {t('props.keepObjects')}
              </label>
            )}

            {/* Feather slider */}
            <div>
              <div className="flex justify-between text-sm mb-0.5">
                <span className="text-ink-secondary">{t('props.feather')}</span>
                <span className="tabular-nums text-ink">
                  {speaker.maskOptions?.feather ?? 0}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={speaker.maskOptions?.feather ?? 0}
                onChange={(e) =>
                  onUpdateSpeakerMaskOptions?.(selectedLayer, {
                    feather: Number(e.target.value),
                  })
                }
                className="w-full accent-accent"
              />
            </div>

            {/* Edge choke / threshold slider */}
            <div>
              <div className="flex justify-between text-sm mb-0.5">
                <span className="text-ink-secondary">{t('props.threshold')}</span>
                <span className="tabular-nums text-ink">
                  {speaker.maskOptions?.threshold ?? 0}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={255}
                step={5}
                value={speaker.maskOptions?.threshold ?? 0}
                onChange={(e) =>
                  onUpdateSpeakerMaskOptions?.(selectedLayer, {
                    threshold: Number(e.target.value),
                  })
                }
                className="w-full accent-accent"
              />
            </div>

            {/* Opacity slider */}
            <div>
              <div className="flex justify-between text-sm mb-0.5">
                <span className="text-ink-secondary">{t('props.speakerOpacity')}</span>
                <span className="tabular-nums text-ink">
                  {Math.round((speaker.maskOptions?.opacity ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={speaker.maskOptions?.opacity ?? 1}
                onChange={(e) =>
                  onUpdateSpeakerMaskOptions?.(selectedLayer, {
                    opacity: Number(e.target.value),
                  })
                }
                className="w-full accent-accent"
              />
            </div>
          </div>
        )}
      </div>
    )
  }

  // 3. Background
  if (selectedLayer === 'background') {
    const bg = project.background
    // The custom gradient edits the current gradient, or starts from the first preset.
    const base = bg.gradient ?? backgroundGradientPresets[0]
    const customGradient = {
      colors: [base.colors[0], base.colors[base.colors.length - 1]],
      angle: base.angle ?? 135,
      type: base.type ?? 'linear',
    }
    const setGradient = (changes) =>
      onUpdateBackground({ type: 'gradient', gradient: { ...customGradient, ...changes } })
    const speakersWithPhotos = project.speakers.filter((s) => s.sourceImageUrl)

    return (
      <div className="bg-surface-panel border border-line-subtle rounded-md p-(--pad-panel) flex flex-col gap-(--row-gap) text-sm text-ink">
        <div className="flex items-center justify-between border-b border-line-subtle pb-1.5">
          <h3 className="font-semibold text-ink text-sm">
            {t('common.background')}
          </h3>
          <span className="text-xs text-ink-tertiary tabular-nums">1280 × 720</span>
        </div>

        {/* Solid color Picker */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t('props.solid')}</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={bg.color || '#111827'}
              onChange={(e) => onUpdateBackground({ color: e.target.value, type: 'solid' })}
              className="color-well rounded-sm border border-line cursor-pointer bg-transparent"
            />
            <span className="tabular-nums text-sm text-ink-secondary">{bg.color}</span>
          </div>

          {/* Quick Color Presets */}
          <div className="grid grid-cols-5 gap-1.5 mt-2">
            {['#0f172a', '#1e1b4b', '#18181b', '#312e81', '#1e293b'].map((hex) => (
              <button
                key={hex}
                onClick={() => onUpdateBackground({ color: hex, type: 'solid' })}
                style={{ backgroundColor: hex }}
                className="swatch w-full h-6 rounded-sm border border-line hover:scale-105 transition-transform"
                title={hex}
              />
            ))}
          </div>
        </div>

        {/* Gradient presets */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium text-ink-secondary">{t('props.gradient')}</label>
            {bg.type === 'gradient' && (
              <button
                onClick={() => onUpdateBackground({ color: bg.color || '#111827', type: 'solid' })}
                className="text-xs text-danger-text hover:underline font-medium"
              >
                {buttonText(t('props.clear'))}
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {backgroundGradientPresets.map((preset) => {
              const gradient = { colors: preset.colors, angle: preset.angle, type: preset.type ?? 'linear' }
              const isActive =
                bg.type === 'gradient' &&
                bg.gradient?.colors?.join() === preset.colors.join() &&
                (bg.gradient?.type ?? 'linear') === gradient.type
              return (
                <button
                  key={preset.id}
                  onClick={() => onUpdateBackground({ type: 'gradient', gradient })}
                  style={{ background: cssGradient(gradient) }}
                  className={`swatch w-full h-8 rounded-sm border hover:scale-105 transition-transform ${
                    isActive ? 'border-accent ring-1 ring-focus' : 'border-line'
                  }`}
                  title={preset.name}
                  aria-label={t('common.gradientOf', { name: preset.name })}
                />
              )
            })}
          </div>
        </div>

        {/* Custom gradient */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t('props.customGradient')}</label>
          <div className="flex items-center gap-2">
            {[0, 1].map((i) => (
              <input
                key={i}
                type="color"
                aria-label={t('props.gradientColour', { n: i + 1 })}
                value={customGradient.colors[i]}
                onChange={(e) => {
                  const colors = [...customGradient.colors]
                  colors[i] = e.target.value
                  setGradient({ colors })
                }}
                className="color-well rounded-sm border border-line cursor-pointer bg-transparent"
              />
            ))}
            <div className="flex rounded-sm border border-line overflow-hidden text-xs" role="group" aria-label={t('props.gradientShape')}>
              {['linear', 'radial'].map((shape) => (
                <button
                  key={t(`props.shape.${shape}`)}
                  onClick={() => setGradient({ type: shape })}
                  aria-pressed={customGradient.type === shape}
                  className={`px-2 py-1 ${
                    customGradient.type === shape ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink' : 'bg-surface-raised text-ink-secondary hover:bg-surface-hover'
                  }`}
                >
                  {t(`props.shape.${shape}`)}
                </button>
              ))}
            </div>
          </div>
          {customGradient.type === 'linear' && (
            <label className="flex items-center gap-2 mt-2 text-xs text-ink-secondary">
              {t('props.angle')}
              <input
                type="range"
                min={0}
                max={359}
                value={customGradient.angle}
                onChange={(e) => setGradient({ angle: Number(e.target.value) })}
                className="flex-1 accent-accent"
              />
              <span className="tabular-nums w-8 text-right">{customGradient.angle}°</span>
            </label>
          )}
        </div>

        {/* Texture */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t('props.texture')}</label>
          <TexturePicker
            initialColors={DEFAULT_TEXTURE_COLORS}
            onPick={(imageUrl) =>
              onUpdateBackground({ type: 'image', imageUrl, imageBlur: 0, imageDarken: 0 })
            }
          />
        </div>

        {/* Photo */}
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t('props.photo')}</label>
          {speakersWithPhotos.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {speakersWithPhotos.map((s) => (
                <button
                  key={s.id}
                  onClick={() =>
                    onUpdateBackground({
                      type: 'image',
                      imageUrl: s.sourceImageUrl,
                      imageBlur: STUDIO_BLUR_PX,
                      imageDarken: STUDIO_DARKEN,
                    })
                  }
                  className="text-xs px-2 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
                  title={t('props.blurredHint')}
                >
                  {buttonText(t('props.blurredNamed', { name: speakerLabel(project, s.id) }))}
                </button>
              ))}
            </div>
          )}
          {bg.type === 'image' && bg.imageUrl ? (
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-xs text-ink-secondary">
                <span className="w-10">{t('props.blur')}</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={bg.imageBlur ?? 0}
                  onChange={(e) => onUpdateBackground({ imageBlur: Number(e.target.value) })}
                  className="flex-1 accent-accent"
                />
                <span className="tabular-nums w-10 text-right">{bg.imageBlur ?? 0}px</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-ink-secondary">
                <span className="w-10">{t('props.darken')}</span>
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={bg.imageDarken ?? 0}
                  onChange={(e) => onUpdateBackground({ imageDarken: Number(e.target.value) })}
                  className="flex-1 accent-accent"
                />
                <span className="tabular-nums w-10 text-right">{Math.round((bg.imageDarken ?? 0) * 100)}%</span>
              </label>
            </div>
          ) : (
            <p className="text-xs text-ink-tertiary">
              {speakersWithPhotos.length > 0 ? t('props.uploadBelowOr') : t('props.uploadBelow')}
            </p>
          )}
        </div>

        {/* Vignette */}
        <label className="flex items-center gap-2 text-xs text-ink-secondary">
          <span className="font-medium">{t('props.vignette')}</span>
          <input
            type="range"
            min={0}
            max={0.8}
            step={0.05}
            value={bg.vignette ?? 0}
            onChange={(e) => onUpdateBackground({ vignette: Number(e.target.value) })}
            className="flex-1 accent-accent"
            aria-label={t('props.vignetteStrength')}
          />
          <span className="tabular-nums w-10 text-right">{Math.round((bg.vignette ?? 0) * 100)}%</span>
        </label>
      </div>
    )
  }

  return null
}

export default PropertiesPanel
