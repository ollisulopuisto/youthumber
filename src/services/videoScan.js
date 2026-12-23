/**
 * Native (desktop-app-only) video scanning: pick a local video file via pywebview's
 * native file dialog, then ask the local CoreML backend to sample it at intervals
 * and score each frame with Apple Vision to find well-framed, in-focus faces.
 */
import { useSyncExternalStore } from 'react'
import { parseErrorResponse, resolveBaseUrl } from './backend'
import { t } from '../i18n/i18n'

export function isDesktopVideoScanAvailable() {
  return typeof window !== 'undefined' && !!window.pywebview?.api?.pick_video_file
}

/**
 * isDesktopVideoScanAvailable as state. The desktop app injects window.pywebview
 * after the page's first render, so a one-shot check during render hides the video
 * buttons until something re-renders (forever, once the speaker cards were memoised).
 * An external store: re-reads when the bridge announces itself, like
 * installNativeMenusWhenReady, and re-checks right after subscribing, which catches
 * a bridge that arrived between the render and the subscription.
 */
export function useDesktopVideoScanAvailable() {
  return useSyncExternalStore(subscribeToBridge, isDesktopVideoScanAvailable)
}

function subscribeToBridge(onChange) {
  window.addEventListener('pywebviewready', onChange)
  return () => window.removeEventListener('pywebviewready', onChange)
}

/** Opens the native file picker. Returns the selected absolute path, or null if cancelled. */
export async function pickVideoFile() {
  if (!isDesktopVideoScanAvailable()) {
    throw new Error(t('service.pickerMissing'))
  }
  return window.pywebview.api.pick_video_file()
}

/**
 * Scans a local video file, groups the faces in it into `numPeople` people, and
 * returns `[{ frameCount, frames: [{ timestampSeconds, image, scores }] }]` — up to
 * `framesPerPerson` face-crop frames per person, best first. Fetch a chosen frame at
 * full resolution with grabFullResolutionFrame.
 *
 * A scan takes minutes and the desktop window drops any request after 60 s, so the
 * engine runs it as a job: this starts it, then polls, calling `onProgress(0–1)`.
 *
 * @param {string} path
 * @param {{ numPeople?: number, framesPerPerson?: number,
 *   onProgress?: (fraction: number) => void, pollMs?: number }} [options]
 */
export async function scanVideoForSpeakers(
  path,
  { numPeople, framesPerPerson, onProgress, pollMs = 1000 } = {}
) {
  const baseUrl = resolveBaseUrl()
  const body = { path }
  if (numPeople != null) body.numPeople = numPeople
  if (framesPerPerson != null) body.framesPerPerson = framesPerPerson

  const response = await fetch(`${baseUrl}/scan-video-speakers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(t('service.scanFailed', { error: await parseErrorResponse(response) }))
  }
  const { jobId } = await response.json()

  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, pollMs))
    const poll = await fetch(`${baseUrl}/scan-video-speakers/${jobId}`)
    if (!poll.ok) {
      throw new Error(t('service.scanFailed', { error: await parseErrorResponse(poll) }))
    }
    const job = await poll.json()
    if (job.status === 'error') throw new Error(job.error)
    onProgress?.(job.progress)
    if (job.status === 'done') return job.people
  }
}

const FRAMES_SHOWN = 12

/**
 * A person's frames in one sort mode ('quality' | 'expression' | 'gesture'), best
 * first, trimmed to what the picker grid shows. The scan sends the top frames of every
 * mode, so switching modes needs no rescan.
 */
export function framesSortedBy(person, mode) {
  return [...person.frames]
    .sort((a, b) => (b.scores?.[mode] ?? 0) - (a.scores?.[mode] ?? 0))
    .slice(0, FRAMES_SHOWN)
}

/** Grabs a single full-resolution frame from a video at the given timestamp. */
export async function grabFullResolutionFrame(path, timestampSeconds) {
  const baseUrl = resolveBaseUrl()
  const response = await fetch(`${baseUrl}/grab-frame`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, timestampSeconds }),
  })

  if (!response.ok) {
    throw new Error(t('service.frameFailed', { error: await parseErrorResponse(response) }))
  }

  const data = await response.json()
  return data.image
}
