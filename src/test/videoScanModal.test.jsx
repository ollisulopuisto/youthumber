// Dropping a video on the window (or File > Import Video…) opens the scan modal
// with the path already chosen: the file is scanned in place, never copied or
// uploaded, and the native picker does not open a second time. Without a path
// the button keeps opening the picker.
import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import VideoScanModal from '../components/ThumbnailEditor/VideoScanModal'
import { pickVideoFile, scanVideoForSpeakers } from '../services/videoScan'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

vi.mock('../services/videoScan', () => ({
  pickVideoFile: vi.fn(async () => '/picked/from-dialog.mp4'),
  // No faces found, so the modal stops at its error phase: these tests assert
  // which path was scanned, not the results view.
  scanVideoForSpeakers: vi.fn(async () => []),
  grabFullResolutionFrame: vi.fn(),
  framesSortedBy: (person) => person.frames,
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container, root
afterEach(() => {
  if (root) {
    act(() => root.unmount())
    root = null
  }
  if (container) {
    container.remove()
    container = null
  }
  vi.clearAllMocks()
})

function renderModal(props = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  const project = createDefaultProject('Test')
  act(() =>
    root.render(
      h(VideoScanModal, {
        project,
        targetSpeakerId: null,
        scan: null,
        onScanComplete: () => {},
        onAssign: () => {},
        onClose: () => {},
        ...props,
      })
    )
  )
}

function scanButton() {
  return [...container.querySelectorAll('button')].find((b) =>
    /choose video|scan video/i.test(b.textContent)
  )
}

describe('VideoScanModal with a pre-chosen path', () => {
  // A dropped video starts scanning at once: no second click, and the progress view is up
  // while the scan runs. The scan below never finishes, so the modal stays on that view.
  const neverFinishes = () => scanVideoForSpeakers.mockImplementationOnce(() => new Promise(() => {}))

  it('starts scanning the dropped file at once and names it', async () => {
    neverFinishes()
    await act(async () => renderModal({ initialPath: '/Movies/talk.mp4' }))
    expect(container.querySelector('[role="progressbar"]')).not.toBeNull()
    expect(container.textContent).toContain('talk.mp4')
  })

  it('scans the dropped file in place without opening the picker', async () => {
    neverFinishes()
    await act(async () => renderModal({ initialPath: '/Movies/talk.mp4' }))
    expect(pickVideoFile).not.toHaveBeenCalled()
    expect(scanVideoForSpeakers).toHaveBeenCalledTimes(1)
    expect(scanVideoForSpeakers).toHaveBeenCalledWith('/Movies/talk.mp4', expect.anything())
  })

  it('waits for a click and opens the picker when no path was dropped', async () => {
    renderModal()
    expect(scanVideoForSpeakers).not.toHaveBeenCalled()
    await act(async () => scanButton().click())
    expect(pickVideoFile).toHaveBeenCalled()
    expect(scanVideoForSpeakers).toHaveBeenCalledWith('/picked/from-dialog.mp4', expect.anything())
  })
})

// Devin on #123: a cached scan must not hide a newly dropped video, and "Scan
// another video" must let the user pick a different file instead of rescanning
// the dropped one.
describe('VideoScanModal scan-session interplay', () => {
  it('scans a dropped video even when a previous scan is cached', async () => {
    scanVideoForSpeakers.mockImplementationOnce(() => new Promise(() => {}))
    await act(async () =>
      renderModal({
        initialPath: '/Movies/b.mp4',
        scan: { path: '/Movies/a.mp4', people: [{ frames: [] }] },
      })
    )
    expect(scanVideoForSpeakers).toHaveBeenCalledWith('/Movies/b.mp4', expect.anything())
    expect(container.textContent).toContain('b.mp4')
  })

  it('shows the cached results when the dropped path is the cached scan', async () => {
    await act(async () =>
      renderModal({
        initialPath: '/Movies/a.mp4',
        scan: { path: '/Movies/a.mp4', people: [{ frames: [] }] },
      })
    )
    expect(scanVideoForSpeakers).not.toHaveBeenCalled()
  })

  it('still reuses the cached scan when reopened without a new path', () => {
    renderModal({ scan: { path: '/Movies/a.mp4', people: [{ frames: [] }] } })
    expect([...container.querySelectorAll('button')].some((b) => b.textContent === 'Scan another video')).toBe(true)
  })

  it('"Scan another video" opens the picker instead of rescanning the dropped file', async () => {
    scanVideoForSpeakers.mockResolvedValueOnce([{ frames: [] }])
    let currentScan = null
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    const project = createDefaultProject('Test')
    const render = () =>
      root.render(
        h(VideoScanModal, {
          project,
          targetSpeakerId: null,
          initialPath: '/Movies/talk.mp4',
          scan: currentScan,
          onScanComplete: (s) => {
            currentScan = s
            act(render)
          },
          onAssign: () => {},
          onClose: () => {},
        })
      )
    await act(async () => render())
    // Let the auto-started scan finish and the parent hand the result back.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(container.textContent).not.toContain('Scan video')
    const another = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Scan another video')
    act(() => another.click())
    await act(async () => scanButton().click())
    expect(pickVideoFile).toHaveBeenCalled()
  })
})


// A scan opened for one card (the video button on it, or a video dropped on it) already says
// which position the frame is for: the large view offers that one, not a left-or-right choice.
describe('VideoScanModal assign buttons', () => {
  const people = [
    { frameCount: 2, frames: [{ timestampSeconds: 1, image: 'data:,a', scores: {} }, { timestampSeconds: 2, image: 'data:,b', scores: {} }] },
  ]
  const assignLabels = () =>
    [...container.querySelectorAll('button')].map((b) => b.textContent).filter((t) => /^[→✓]/.test(t))
  const openLarge = () => {
    const frame = [...container.querySelectorAll('button')].find((b) => b.title === 'Click to view large')
    act(() => frame.click())
  }
  const project = createDefaultProject('Test')
  const speakers = project.speakers

  it('offers only the card the video was dropped on', () => {
    renderModal({ project, targetSpeakerId: speakers[0].id, scan: { path: '/v/a.mp4', people } })
    openLarge()
    expect(assignLabels()).toHaveLength(1)
  })

  it('can still show the other positions on request', () => {
    renderModal({ project, targetSpeakerId: speakers[0].id, scan: { path: '/v/a.mp4', people } })
    openLarge()
    const more = [...container.querySelectorAll('button')].find((b) => /other positions/i.test(b.textContent))
    expect(more).toBeDefined()
    act(() => more.click())
    expect(assignLabels()).toHaveLength(speakers.length)
  })

  it('offers every position when the scan has no particular card', () => {
    renderModal({ project, targetSpeakerId: null, scan: { path: '/v/a.mp4', people } })
    openLarge()
    expect(assignLabels()).toHaveLength(speakers.length)
    expect([...container.querySelectorAll('button')].some((b) => /other positions/i.test(b.textContent))).toBe(false)
  })
})
