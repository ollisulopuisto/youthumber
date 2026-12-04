import { useEffect, useRef, useState } from 'react'
import { isVideoName } from '../../services/videoDrop'
import { speakerIdAt } from '../../modules/video/dropTarget'

const hasFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files')

/**
 * Instant feedback for dragging a video onto the window. The page sees the drag before the
 * desktop shell has resolved the file's real path and opened the scan, so this answers at once:
 * a drop target while dragging, "Opening <name>…" on drop, and a plain message if the file is
 * no video or the scan never opens. `opened` changes when the scan opens, which ends the wait.
 */
function VideoDropFeedback({ opened, timeoutMs = 4000, describeSpeaker }) {
  const [hover, setHover] = useState(false)
  const [overCard, setOverCard] = useState(null) // speaker card under the dragged file
  const [pending, setPending] = useState(null) // { name, openedThen }: file being opened
  const [problem, setProblem] = useState(null)
  const timers = useRef([])
  const openedRef = useRef(opened)
  useEffect(() => {
    openedRef.current = opened
  }, [opened])

  const later = (fn, ms) => {
    const id = setTimeout(fn, ms)
    timers.current.push(id)
  }
  const clearTimers = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }

  useEffect(() => {
    const onEnter = (e) => {
      if (!hasFiles(e)) return
      setHover(true)
      setOverCard(speakerIdAt(e.clientX, e.clientY))
    }
    const onLeave = (e) => {
      // Leaving the window reports no element entered; moving between elements does.
      if (!e.relatedTarget) {
        setHover(false)
        setOverCard(null)
      }
    }
    const onDrop = (e) => {
      setHover(false)
      setOverCard(null)
      if (!hasFiles(e)) return
      const names = Array.from(e.dataTransfer.files ?? []).map((f) => f.name)
      const video = names.find(isVideoName)
      clearTimers()
      setProblem(null)
      if (!video) {
        setPending(null)
        if (names.length) {
          setProblem(`${names[0]} is not a video the scan can open (MP4, MOV, MKV and similar).`)
          later(() => setProblem(null), 7000)
        }
        return
      }
      const openedThen = openedRef.current
      setPending({ name: video, openedThen })
      later(() => {
        setPending(null)
        // The scan opened meanwhile: nothing went wrong.
        if (openedRef.current !== openedThen) return
        setProblem(`Could not open ${video} by dropping it. Use Import video… to choose it instead.`)
        later(() => setProblem(null), 9000)
      }, timeoutMs)
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
      clearTimers()
    }
  }, [timeoutMs])

  // The card under the dragged file shows it will receive the video.
  useEffect(() => {
    if (!overCard) return
    const card = document.querySelector(`[data-speaker-id="${overCard}"]`)
    card?.setAttribute('data-drop-target', 'true')
    return () => card?.removeAttribute('data-drop-target')
  }, [overCard])

  // The scan opening ends the wait: the notice only counts while `opened` is what it was at the drop.
  const waitingFor = pending && pending.openedThen === opened ? pending.name : null

  return (
    <>
      {hover && overCard && (
        <div
          className="pointer-events-none fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 rounded-xl border border-accent-500 bg-gray-900 px-4 py-2.5 text-[12px] font-medium text-gray-100 shadow-2xl"
          aria-hidden="true"
        >
          Drop to use the video for {describeSpeaker ? describeSpeaker(overCard) : 'this position'}
        </div>
      )}
      {hover && !overCard && (
        <div
          className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-accent-600/15 backdrop-blur-sm"
          aria-hidden="true"
        >
          <div className="absolute inset-3 rounded-2xl border-2 border-dashed border-accent-400" />
          <p className="relative rounded-xl bg-gray-900/90 border border-gray-700 px-5 py-3 text-sm font-medium text-gray-100">
            Drop a video to scan it for speaker frames
          </p>
        </div>
      )}
      {waitingFor && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-[12px] text-gray-100 shadow-2xl"
        >
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-600 border-t-accent-500" />
          Opening {waitingFor}…
        </div>
      )}
      {problem && (
        <div
          role="alert"
          className="fixed bottom-5 left-1/2 z-[70] max-w-md -translate-x-1/2 rounded-xl border border-red-500/50 bg-gray-900 px-4 py-2.5 text-[12px] text-red-300 shadow-2xl"
        >
          {problem}
        </div>
      )}
    </>
  )
}

export default VideoDropFeedback
