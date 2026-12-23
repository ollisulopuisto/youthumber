import { useEffect, useRef, useState } from 'react'
import {
  pickVideoFile,
  scanVideoForSpeakers,
  grabFullResolutionFrame,
  framesSortedBy,
} from '../../services/videoScan'
import { speakerLabel } from '../../modules/thumbnail/thumbnailState'
import { buttonText } from '../../modules/commands/buttonText'

const MAX_PEOPLE = 6

const SORT_MODES = [
  { id: 'quality', label: 'Best quality', hint: 'sharp, well lit, eyes open' },
  { id: 'expression', label: 'Most expressive', hint: 'smiling, talking, eyebrows up' },
  { id: 'gesture', label: 'Gesturing', hint: 'hands up, pointing' },
]

function formatTimestamp(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.round(seconds % 60)
  const mm = String(m).padStart(h ? 2 : 1, '0')
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`
}

function fileName(path) {
  return path?.split('/').pop() ?? ''
}

/**
 * Scan a video once, see up to 12 frames per detected person, click a frame to view it
 * large, and put it on any speaker position. The last scan is kept by the parent
 * (`scan` / `onScanComplete`) so opening the picker for another speaker doesn't rescan.
 */
function VideoScanModal({ project, targetSpeakerId, initialPath = null, scan, onScanComplete, onAssign, onClose }) {
  // A freshly dropped path outranks the cached scan; the cache is only for
  // reopening without a new file. "Scan another video" clears the selection,
  // so its next scan picks a file instead of repeating the dropped one.
  const [selectedPath, setSelectedPath] = useState(initialPath)
  const [phase, setPhase] = useState(
    scan && (!initialPath || scan.path === initialPath) ? 'results' : 'setup'
  ) // setup | scanning | results | error
  const [numPeople, setNumPeople] = useState(Math.min(MAX_PEOPLE, project.speakers.length))
  const [error, setError] = useState(null)
  const [viewing, setViewing] = useState(null) // { personIndex, frameIndex }
  const [pendingSpeakerId, setPendingSpeakerId] = useState(null)
  const [assigned, setAssigned] = useState({}) // speakerId -> timestampSeconds
  const [sortMode, setSortMode] = useState('quality')
  const [showAllPositions, setShowAllPositions] = useState(false)
  const [progress, setProgress] = useState(0)
  const closeRef = useRef(null)

  const people = scan?.people ?? []
  const autoStarted = useRef(false)

  const startScan = async () => {
    setError(null)
    try {
      // A dropped or menu-imported video arrives with its path: scan it in
      // place, never copied or uploaded, and skip the picker.
      const path = selectedPath ?? (await pickVideoFile())
      if (!path) return
      setProgress(0)
      setPhase('scanning')
      const result = await scanVideoForSpeakers(path, { numPeople, onProgress: setProgress })
      if (!result.length) {
        setError(
          'No clear, well-framed faces were found. The video may be too dark, too zoomed out, or people are rarely on camera.'
        )
        setPhase('error')
        return
      }
      onScanComplete({ path, people: result })
      setAssigned({})
      setPhase('results')
    } catch (err) {
      setError(err.message)
      setPhase('error')
    }
  }

  // A dropped (or menu-imported) video starts scanning on the spot: the click would only
  // repeat what the drop already said. Cached results for the same file are shown as they are.
  // The ref keeps a development double-mount from starting the scan twice.
  useEffect(() => {
    if (!initialPath || phase !== 'setup' || autoStarted.current) return
    autoStarted.current = true
    startScan()
    // Only on opening: later phase changes ("Scan another video") must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const assign = async (speakerId, frame) => {
    setPendingSpeakerId(speakerId)
    try {
      const fullResUrl = await grabFullResolutionFrame(scan.path, frame.timestampSeconds)
      const image = new Image()
      image.src = fullResUrl
      await new Promise((resolve, reject) => {
        image.onload = resolve
        image.onerror = reject
      })
      onAssign(speakerId, fullResUrl, { fromVideo: true, width: image.naturalWidth, height: image.naturalHeight })
      setAssigned((prev) => ({ ...prev, [speakerId]: frame.timestampSeconds }))
    } catch (err) {
      setError(err.message)
    } finally {
      setPendingSpeakerId(null)
    }
  }

  const viewedPerson = viewing ? people[viewing.personIndex] : null
  const viewedFrames = viewedPerson ? framesSortedBy(viewedPerson, sortMode) : []
  const viewedFrame = viewing ? viewedFrames[viewing.frameIndex] : null

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    return () => {
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (viewing) {
          setViewing(null)
        } else {
          onClose()
        }
      } else if (viewing && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        const delta = e.key === 'ArrowRight' ? 1 : -1
        setViewing((v) => ({
          ...v,
          frameIndex: (v.frameIndex + delta + viewedFrames.length) % viewedFrames.length,
        }))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, viewing, viewedFrames.length])

  // Target speaker first, so "use for this slot" is the obvious button.
  const speakersInOrder = [...project.speakers].sort(
    (a, b) => (b.id === targetSpeakerId) - (a.id === targetSpeakerId)
  )

  // A scan opened for one card already says which position the frame is for: offer that one,
  // with the others a click away. Without a card (or a stale one) every position is offered.
  const hasTarget = project.speakers.some((s) => s.id === targetSpeakerId)
  const offered = hasTarget && !showAllPositions ? speakersInOrder.filter((s) => s.id === targetSpeakerId) : speakersInOrder

  const assignButtons = (frame, size = 'sm') => (
    <div className="flex flex-wrap items-center gap-1.5">
      {offered.map((speaker) => {
        const isTarget = speaker.id === targetSpeakerId
        const isAssignedHere = assigned[speaker.id] === frame.timestampSeconds
        return (
          <button
            key={speaker.id}
            onClick={() => assign(speaker.id, frame)}
            disabled={pendingSpeakerId !== null}
            className={`rounded-sm border transition-colors disabled:opacity-50 ${
              size === 'lg' ? 'text-sm px-3 py-1.5' : 'text-sm px-2 py-1'
            } ${
              isAssignedHere
                ? 'bg-surface-active border-line-strong text-ink'
                : isTarget
                  ? 'bg-accent-fill hover:bg-accent-fill-hover border-accent text-on-accent'
                  : 'bg-surface-panel hover:bg-surface-hover border-line-strong text-ink'
            }`}
          >
            {pendingSpeakerId === speaker.id
              ? '…'
              : `${isAssignedHere ? '✓' : '→'} ${speakerLabel(project, speaker.id)}`}
          </button>
        )
      })}
      {hasTarget && !showAllPositions && project.speakers.length > 1 && (
        <button
          onClick={() => setShowAllPositions(true)}
          className="text-sm px-2 py-1 text-ink-secondary hover:text-ink underline"
        >
          {buttonText('Other positions…')}
        </button>
      )}
    </div>
  )

  return (
    <div
      className="fixed inset-0 z-50 bg-surface-scrim flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pick speaker frames from a video"
    >
      <div
        className="bg-surface-raised rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto p-5 shadow-dialog flex flex-col gap-4 text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-md font-semibold text-ink">Pick speaker frames from a video</h2>
          <div className="flex items-center gap-3">
            {phase === 'results' && (
              <button
                onClick={() => {
                  setSelectedPath(null)
                  setPhase('setup')
                }}
                className="text-sm text-ink-secondary hover:text-ink underline"
              >
                {buttonText('Scan another video')}
              </button>
            )}
            <button
              ref={closeRef}
              onClick={onClose}
              className="text-ink-secondary hover:text-ink text-sm font-medium rounded-sm px-1.5 py-0.5"
              aria-label="Close"
            >
              {buttonText('Close')}
            </button>
          </div>
        </div>

        {phase === 'setup' && (
          <div className="flex flex-col items-center gap-4 py-10">
            <label className="flex items-center gap-2 text-sm text-ink-secondary">
              People in the video
              <input
                type="number"
                min={1}
                max={MAX_PEOPLE}
                value={numPeople}
                onChange={(e) =>
                  setNumPeople(Math.min(MAX_PEOPLE, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-14 bg-surface-sunken border border-line rounded-sm px-2 py-1 text-ink"
              />
            </label>
            <p className="text-sm text-ink-tertiary max-w-sm text-center">
              Count everyone who is on camera, even people you will leave off the thumbnail.
            </p>
            {selectedPath && (
              <p className="text-sm text-ink-secondary max-w-sm text-center break-all">
                {fileName(selectedPath)}
              </p>
            )}
            <button
              onClick={startScan}
              className="px-4 py-2 rounded-sm bg-accent-fill hover:bg-accent-fill-hover text-on-accent text-md font-semibold"
            >
              {buttonText(selectedPath ? 'Scan video' : 'Choose video…')}
            </button>
          </div>
        )}

        {phase === 'scanning' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <div className="w-8 h-8 border-2 border-line border-t-accent rounded-pill animate-spin" />
            <div
              className="w-64 h-1.5 bg-surface-active rounded-pill overflow-hidden"
              role="progressbar"
              aria-label="Scan progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
            </div>
            {selectedPath && (
              <p className="text-sm text-ink-secondary max-w-sm text-center break-all">{fileName(selectedPath)}</p>
            )}
            <p className="text-sm text-ink-secondary tabular-nums">{Math.round(progress * 100)}%</p>
            <p className="text-sm text-ink-secondary text-center max-w-md">
              Looking at a frame every 5 seconds for faces, expressions and hands — roughly 5
              minutes per hour of video…
            </p>
          </div>
        )}

        {phase === 'error' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <span className="text-xl">⚠️</span>
            <p className="text-sm text-danger-text max-w-sm">{error}</p>
            <button
              onClick={() => setPhase('setup')}
              className="text-sm px-3 py-1.5 rounded-sm bg-surface-panel hover:bg-surface-hover text-ink border border-line-strong"
            >
              {buttonText('Try again')}
            </button>
          </div>
        )}

        {phase === 'results' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2 -mt-1">
              <p className="text-sm text-ink-tertiary">
                {fileName(scan.path)} · {people.length} {people.length === 1 ? 'person' : 'people'},
                most-seen first. Click a frame to see it large.
              </p>
              <div
                className="flex rounded-sm border border-line overflow-hidden text-sm"
                role="group"
                aria-label="Sort frames by"
              >
                {SORT_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setSortMode(mode.id)}
                    aria-pressed={sortMode === mode.id}
                    title={mode.hint}
                    className={`px-2.5 py-1 transition-colors ${
                      sortMode === mode.id
                        ? 'bg-surface-active ring-1 ring-inset ring-line-strong font-semibold text-ink'
                        : 'bg-surface-raised hover:bg-surface-hover text-ink-secondary'
                    }`}
                  >
                    {buttonText(mode.label)}
                  </button>
                ))}
              </div>
            </div>
            {error && <p className="text-sm text-danger-text">{error}</p>}
            {people.map((person, personIndex) => (
              <section key={personIndex} className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-ink-secondary">
                  Person {personIndex + 1}{' '}
                  <span className="font-normal text-ink-tertiary">· seen in {person.frameCount} frames</span>
                  {sortMode !== 'quality' &&
                    !person.frames.some((f) => (f.scores?.[sortMode] ?? 0) > 0) && (
                      <span className="font-normal text-ink-secondary">
                        {' '}
                        · no {sortMode === 'gesture' ? 'gestures' : 'expressions'} found — showing
                        frames unranked
                      </span>
                    )}
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                  {framesSortedBy(person, sortMode).map((frame, frameIndex) => {
                    const assignedTo = project.speakers.filter(
                      (s) => assigned[s.id] === frame.timestampSeconds
                    )
                    return (
                      <button
                        key={frame.timestampSeconds}
                        onClick={() => setViewing({ personIndex, frameIndex })}
                        className={`group relative rounded-md overflow-hidden border bg-surface-sunken text-left ${
                          assignedTo.length ? 'border-accent' : 'border-line-subtle hover:border-accent'
                        }`}
                        title="Click to view large"
                      >
                        <div className="aspect-[4/5] overflow-hidden bg-surface-sunken">
                          <img
                            src={frame.image}
                            alt={`Person ${personIndex + 1} at ${formatTimestamp(frame.timestampSeconds)}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="flex justify-between px-1.5 py-1 text-xs tabular-nums text-ink-secondary">
                          <span>{formatTimestamp(frame.timestampSeconds)}</span>
                          {assignedTo.length > 0 && <span className="text-ok-text">✓</span>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {viewedFrame && (
        <div
          className="fixed inset-0 z-[60] bg-surface-app flex flex-col items-center justify-center gap-4 p-6"
          onClick={() => setViewing(null)}
        >
          <div className="relative flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() =>
                setViewing((v) => ({
                  ...v,
                  frameIndex: (v.frameIndex - 1 + viewedFrames.length) % viewedFrames.length,
                }))
              }
              className="text-xl text-ink-secondary hover:text-ink px-2"
              aria-label="Previous frame"
            >
              ‹
            </button>
            <img
              src={viewedFrame.image}
              alt={`Person ${viewing.personIndex + 1} at ${formatTimestamp(viewedFrame.timestampSeconds)}`}
              className="max-h-[70vh] max-w-[75vw] rounded-lg shadow-dialog object-contain"
            />
            <button
              onClick={() =>
                setViewing((v) => ({ ...v, frameIndex: (v.frameIndex + 1) % viewedFrames.length }))
              }
              className="text-xl text-ink-secondary hover:text-ink px-2"
              aria-label="Next frame"
            >
              ›
            </button>
          </div>
          <div className="flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-ink-secondary tabular-nums">
              Person {viewing.personIndex + 1} · {formatTimestamp(viewedFrame.timestampSeconds)} ·{' '}
              {viewing.frameIndex + 1}/{viewedFrames.length} · ← → to browse, Esc to close
            </p>
            {assignButtons(viewedFrame, 'lg')}
          </div>
        </div>
      )}
    </div>
  )
}

export default VideoScanModal
