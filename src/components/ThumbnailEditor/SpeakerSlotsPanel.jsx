import { memo, useRef } from 'react'
import { useDesktopVideoScanAvailable } from '../../services/videoScan'
import { positionLabels } from '../../modules/thumbnail/layouts'
import MattingModelBanner from './MattingModelBanner'
import { buttonText } from '../../modules/commands/buttonText'
import { commandProps } from '../../modules/commands/commandProps'
import { t, useLanguage } from '../../i18n/i18n'


// Monochrome line icon (follows the current text color), instead of an emoji.
function PhotoIcon({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4.5" width="18" height="15" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m4 17 5-5 4 4 2.5-2.5L20 17" />
    </svg>
  )
}

function readFileAsDataUrl(e, callback) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = (event) => callback(event.target.result)
  reader.readAsDataURL(file)
  e.target.value = ''
}

// Memoised: a card only depends on its own speaker, and the parent passes stable handlers,
// so edits elsewhere in the project skip it.
const SpeakerCard = memo(function SpeakerCard({
  speaker,
  index,
  count,
  videoScanAvailable,
  onUploadSpeakerSource,
  onTriggerRemoveBackground,
  onAutoFrameSpeaker,
  onRemoveSpeaker,
  onRenameSpeaker,
  onMoveSpeaker,
  onOpenVideoScan,
  onSelectSpeaker,
  onEditMask,
  onToggleManualMask,
  selected,
}) {
  useLanguage() // memoised, so it asks for the words itself
  const inputRef = useRef(null)
  const hasSource = !!speaker.sourceImageUrl
  const hasCutout = !!speaker.cutoutUrl
  const position = positionLabels(count)[index]

  return (
    <div
      data-speaker-id={speaker.id}
      aria-current={selected ? 'true' : undefined}
      onClick={() => onSelectSpeaker?.(speaker.id)}
      className={`flex-1 min-w-[240px] bg-surface-panel border rounded-md p-3 flex flex-col gap-2.5 transition-shadow data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-focus data-[drop-target=true]:border-accent ${
        selected ? 'border-accent/55 ring-1 ring-focus' : 'border-line-subtle'
      }`}
    >
      {/* Header: position, editable name, move left/right, clear */}
      <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold text-ink-secondary shrink-0">
            {position}
          </span>
          <span className="text-ink-disabled" aria-hidden="true">
            ·
          </span>
          <input
            type="text"
            value={speaker.name}
            onChange={(e) => onRenameSpeaker(speaker.id, e.target.value)}
            placeholder={t('speaker.name')}
            aria-label={t('speaker.nameOf', { position })}
            className="min-w-0 flex-1 bg-transparent hover:bg-surface-hover focus:bg-surface-hover rounded-sm px-1 py-0.5 text-sm font-semibold text-ink border border-transparent"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {count > 1 && (
            <>
              <button
                onClick={() => onMoveSpeaker(speaker.id, -1)}
                disabled={index === 0}
                className="icon-button rounded-sm text-sm bg-surface-panel hover:bg-surface-hover disabled:opacity-30 text-ink-secondary"
                title={t('speaker.moveLeft')}
                aria-label={t('speaker.moveLeftNamed', { name: speaker.name })}
              >
                ←
              </button>
              <button
                onClick={() => onMoveSpeaker(speaker.id, 1)}
                disabled={index === count - 1}
                className="icon-button rounded-sm text-sm bg-surface-panel hover:bg-surface-hover disabled:opacity-30 text-ink-secondary"
                title={t('speaker.moveRight')}
                aria-label={t('speaker.moveRightNamed', { name: speaker.name })}
              >
                →
              </button>
            </>
          )}
          {hasSource && (
            <button
              onClick={() => onRemoveSpeaker(speaker.id)}
              {...commandProps('delete', t('speaker.clearPhoto'))}
              className="text-xs text-danger-text font-medium px-1.5 py-0.5 rounded-sm hover:bg-danger-subtle transition-colors"
            >
              {buttonText(t('speaker.clear'))}
            </button>
          )}
        </div>
      </div>

      {!hasSource ? (
        <div className="flex flex-col gap-2">
          <button
            onClick={() => inputRef.current?.click()}
            className="border-2 border-dashed border-line hover:border-line-strong rounded-md p-4 flex flex-col items-center justify-center gap-1.5 bg-surface-raised hover:bg-surface-hover transition-colors text-center group"
          >
            <PhotoIcon className="w-7 h-7 text-ink-secondary group-hover:text-ink transition-colors" />
            <span className="text-sm font-medium text-ink-secondary">{buttonText(t('speaker.upload'))}</span>
            <span className="text-xs text-ink-tertiary">{t('speaker.formats')}</span>
          </button>
          {videoScanAvailable && (
            <button
              onClick={() => onOpenVideoScan(speaker.id)}
              className="text-sm py-1.5 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
            >
              {buttonText(t('speaker.pickFrame'))}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full h-16 rounded-sm bg-surface-sunken border border-line-subtle overflow-hidden">
                <img src={speaker.sourceImageUrl} alt={t('speaker.original')} className="w-full h-full object-cover" />
              </div>
              <span className="text-xs text-ink-tertiary font-medium">{t('speaker.original')}</span>
            </div>
            {speaker.maskUrl && (
              <div className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full h-16 rounded-sm bg-surface-sunken border border-line-subtle overflow-hidden">
                  <img src={speaker.maskUrl} alt={t('speaker.mask')} className="w-full h-full object-cover invert" />
                </div>
                <span className="text-xs text-ink-tertiary font-medium">{t('speaker.mask')}</span>
              </div>
            )}
            <div className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full h-16 rounded-sm bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:8px_8px] bg-surface-sunken border border-line-subtle overflow-hidden flex items-center justify-center">
                {hasCutout ? (
                  <img src={speaker.cutoutUrl} alt={t('speaker.cutout')} className="w-full h-full object-contain" />
                ) : (
                  <span className="text-xs text-ink-tertiary">{t('speaker.notCutOut')}</span>
                )}
              </div>
              <span className="text-xs text-ink-tertiary font-medium">{t('speaker.cutout')}</span>
            </div>
          </div>

          {speaker.isProcessing ? (
            <div className="flex flex-col gap-1 mt-1">
              <div className="flex justify-between text-xs text-accent-text font-medium">
                <span>{speaker.processingStatus || t('speaker.removing')}</span>
                <span>{speaker.processingProgress}%</span>
              </div>
              <div className="w-full bg-surface-active h-1.5 rounded-pill overflow-hidden">
                <div
                  className="bg-accent h-full"
                  style={{ width: `${speaker.processingProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              <button
                onClick={() => onTriggerRemoveBackground(speaker.id)}
                {...commandProps('removeBackground', hasCutout ? t('speaker.rerun') : undefined)}
                className={`flex-1 py-1.5 rounded-sm text-sm font-semibold transition-colors ${
                  hasCutout
                    ? 'bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong'
                    : 'bg-accent-fill hover:bg-accent-fill-hover text-on-accent'
                }`}
              >
                {buttonText(hasCutout ? t('speaker.rerun') : t('cmd.removeBackground'))}
              </button>
              {hasCutout && (
                <button
                  onClick={() => onAutoFrameSpeaker(speaker.id)}
                  className="px-2 py-1.5 rounded-sm text-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
                  {...commandProps('autoFrame')}
                >
                  {buttonText(t('cmd.autoFrame'))}
                </button>
              )}
              <button
                onClick={() => inputRef.current?.click()}
                className="px-2 py-1.5 rounded-sm text-sm bg-surface-panel hover:bg-surface-hover text-ink-secondary border border-line-strong"
                title={t('speaker.replaceHint')}
              >
                {buttonText(t('common.replace'))}
              </button>
              {videoScanAvailable && (
                <button
                  onClick={() => onOpenVideoScan(speaker.id)}
                  className="px-2 py-1.5 rounded-sm text-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
                  title={t('speaker.videoHint')}
                >
                  {buttonText(t('speaker.video'))}
                </button>
              )}
            </div>
          )}

          {speaker.maskUrl && !speaker.isProcessing && (
            <div className="flex flex-col gap-1.5">
              <button
                onClick={() => onEditMask?.(speaker.id)}
                className="w-full py-1.5 rounded-sm text-sm font-medium border bg-surface-panel border-line-strong text-ink hover:bg-surface-hover"
                title={t('speaker.editMaskHint')}
              >
                {buttonText(speaker.manualMaskUrl ? t('speaker.editPaintedMask') : t('speaker.editMask'))}
              </button>
              {speaker.manualMaskUrl && (
                <label className="flex items-center gap-2 text-sm text-ink-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={speaker.manualMaskEnabled !== false}
                    onChange={(e) => onToggleManualMask?.(speaker.id, e.target.checked)}
                    className="accent-accent"
                  />
                  {t('speaker.useHandEdits')}
                </label>
              )}
            </div>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => readFileAsDataUrl(e, (dataUrl) => onUploadSpeakerSource(speaker.id, dataUrl))}
      />
    </div>
  )
})

function SpeakerSlotsPanel({
  project,
  onUploadSpeakerSource,
  onTriggerRemoveBackground,
  onAutoFrameSpeaker,
  onRemoveSpeaker,
  onRenameSpeaker,
  onMoveSpeaker,
  onUploadBackgroundImage,
  onClearBackgroundImage,
  onOpenVideoScan,
  selectedLayer,
  onSelectSpeaker,
  onEditMask,
  onToggleManualMask,
  onMatchHeadSizes,
}) {
  const bgInputRef = useRef(null)
  const videoScanAvailable = useDesktopVideoScanAvailable()

  return (
    <div className="w-full bg-surface-app border-t border-line-subtle p-3 sm:p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MattingModelBanner />
        {project.speakers.filter((s) => s.sourceImageUrl).length >= 2 && (
          <button
            onClick={() => onMatchHeadSizes()}
            className="text-sm px-3 py-1.5 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
            {...commandProps('matchHeadSizes')}
          >
            {buttonText(t('cmd.matchHeadSizes'))}
          </button>
        )}
        {videoScanAvailable && (
          <button
            onClick={() => onOpenVideoScan(null)}
            className="text-sm px-3 py-1.5 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
            title={t('speaker.pickFramesHint')}
          >
            {buttonText(t('speaker.pickFrames'))}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 sm:gap-4 items-stretch">
        {project.speakers.map((speaker, index) => (
          <SpeakerCard
            key={speaker.id}
            speaker={speaker}
            index={index}
            count={project.speakers.length}
            videoScanAvailable={videoScanAvailable}
            onUploadSpeakerSource={onUploadSpeakerSource}
            onTriggerRemoveBackground={onTriggerRemoveBackground}
            onAutoFrameSpeaker={onAutoFrameSpeaker}
            onRemoveSpeaker={onRemoveSpeaker}
            onRenameSpeaker={onRenameSpeaker}
            onMoveSpeaker={onMoveSpeaker}
            onOpenVideoScan={onOpenVideoScan}
            onSelectSpeaker={onSelectSpeaker}
            onEditMask={onEditMask}
            onToggleManualMask={onToggleManualMask}
            selected={selectedLayer === speaker.id}
          />
        ))}

        {/* Background card */}
        <div className="flex-1 min-w-[220px] bg-surface-panel border border-line-subtle rounded-md p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between border-b border-line-subtle pb-1.5">
            <span className="font-semibold text-sm text-ink">{t('common.background')}</span>
            {project.background.imageUrl && (
              <button
                onClick={onClearBackgroundImage}
                className="text-xs text-danger-text font-medium px-1.5 py-0.5 rounded-sm hover:bg-danger-subtle transition-colors"
              >
                {buttonText(t('speaker.clearImage'))}
              </button>
            )}
          </div>

          {project.background.imageUrl ? (
            <div className="flex items-center gap-3">
              <div className="w-24 h-16 rounded-sm bg-surface-sunken border border-line-subtle overflow-hidden">
                <img src={project.background.imageUrl} alt={t('common.background')} className="w-full h-full object-cover" />
              </div>
              <button
                onClick={() => bgInputRef.current?.click()}
                className="text-sm px-2.5 py-1 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong transition-colors"
              >
                {buttonText(t('speaker.changePhoto'))}
              </button>
            </div>
          ) : (
            <button
              onClick={() => bgInputRef.current?.click()}
              className="border-2 border-dashed border-line hover:border-line-strong rounded-md p-3 flex flex-col items-center justify-center gap-1 bg-surface-raised hover:bg-surface-hover transition-colors text-center group"
            >
              <PhotoIcon className="w-6 h-6 text-ink-secondary group-hover:text-ink transition-colors" />
              <span className="text-sm font-medium text-ink-secondary">{buttonText(t('speaker.uploadBackground'))}</span>
              <span className="text-xs text-ink-tertiary">{t('speaker.backgroundFits')}</span>
            </button>
          )}

          <input
            ref={bgInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => readFileAsDataUrl(e, onUploadBackgroundImage)}
          />
        </div>
      </div>
    </div>
  )
}

export default SpeakerSlotsPanel
