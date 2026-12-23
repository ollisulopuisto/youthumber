import { describe, it, expect, vi, afterEach } from 'vitest'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import VideoDropFeedback from '../components/ThumbnailEditor/VideoDropFeedback'
import { isVideoName } from '../services/videoDrop'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root
let container
afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  root = container = undefined
  vi.useRealTimers()
  // jsdom has none of its own; cardUnderPointer adds one, and the next test must not find it.
  delete document.elementFromPoint
  document.querySelectorAll('[data-speaker-id]').forEach((card) => card.remove())
})

function render(element) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(element))
  return { rerender: (next) => act(() => root.render(next)) }
}

const screen = {
  queryByText: (re) => (re.test(document.body.textContent) ? document.body : null),
  getByText: (re) => {
    if (!re.test(document.body.textContent)) throw new Error(`No text ${re}`)
    return document.body
  },
  queryByRole: (role) => document.querySelector(`[role="${role}"]`),
  getByRole: (role) => {
    const el = document.querySelector(`[role="${role}"]`)
    if (!el) throw new Error(`No role ${role}`)
    return el
  },
}

function drag(type, { files = ['clip.mp4'], withFiles = true, relatedTarget = null } = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  event.dataTransfer = {
    types: withFiles ? ['Files'] : ['text/plain'],
    files: withFiles ? files.map((name) => ({ name })) : [],
  }
  event.relatedTarget = relatedTarget
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('isVideoName', () => {
  it('knows the containers the scan can open, in any case', () => {
    for (const name of ['a.mp4', 'a.MOV', 'a.m4v', 'a.mkv', 'a.webm', 'a.avi']) {
      expect(isVideoName(name)).toBe(true)
    }
  })
  it('rejects other files, including TypeScript .ts', () => {
    for (const name of ['a.txt', 'a.ts', 'a.png', 'mp4']) expect(isVideoName(name)).toBe(false)
  })
})

describe('VideoDropFeedback', () => {
  it('shows a drop target as soon as a file is dragged over the window', () => {
    render(<VideoDropFeedback opened={undefined} />)
    expect(screen.queryByText(/drop a video/i)).toBeNull()
    drag('dragenter')
    expect(screen.queryByText(/drop a video/i)).not.toBeNull()
  })

  it('shows nothing for a dragged selection of text', () => {
    render(<VideoDropFeedback opened={undefined} />)
    drag('dragenter', { withFiles: false })
    expect(screen.queryByText(/drop a video/i)).toBeNull()
  })

  it('hides the drop target when the drag leaves the window', () => {
    render(<VideoDropFeedback opened={undefined} />)
    drag('dragenter')
    drag('dragleave')
    expect(screen.queryByText(/drop a video/i)).toBeNull()
  })

  it('says at once that a dropped video is being opened', () => {
    render(<VideoDropFeedback opened={undefined} />)
    drag('dragenter')
    drag('drop')
    expect(screen.queryByText(/drop a video/i)).toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(/clip\.mp4/)
  })

  it('clears the notice when the scan opens', () => {
    const { rerender } = render(<VideoDropFeedback opened={undefined} />)
    drag('drop')
    rerender(<VideoDropFeedback opened={{ initialPath: '/v/clip.mp4' }} />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('tells the user straight away when a dropped file is not a video', () => {
    render(<VideoDropFeedback opened={undefined} />)
    drag('drop', { files: ['notes.txt'] })
    expect(screen.getByRole('alert').textContent).toMatch(/notes\.txt/)
  })

  it('reports a video that never opened, instead of staying silent', () => {
    vi.useFakeTimers()
    render(<VideoDropFeedback opened={undefined} timeoutMs={3000} />)
    drag('drop')
    act(() => {
      vi.advanceTimersByTime(3100)
    })
    expect(screen.getByRole('alert').textContent).toMatch(/Import video/)
  })

  it('does not report a timeout once the scan has opened', () => {
    vi.useFakeTimers()
    const { rerender } = render(<VideoDropFeedback opened={undefined} timeoutMs={3000} />)
    drag('drop')
    rerender(<VideoDropFeedback opened={{ initialPath: '/v/clip.mp4' }} timeoutMs={3000} />)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('video suffixes', () => {
  it('match the desktop shell, which decides what a drop may open', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const { VIDEO_SUFFIXES } = await import('../services/videoDrop')
    const ffmpeg = readFileSync(resolve(import.meta.dirname, '../../youthumber/ffmpegframes.py'), 'utf8')
    const gui = readFileSync(resolve(import.meta.dirname, '../../youthumber/gui.py'), 'utf8')
    const extra = [...ffmpeg.slice(ffmpeg.indexOf('EXTRA_VIDEO_SUFFIXES')).split(')')[0].matchAll(/"(\.[a-z0-9]+)"/g)].map((m) => m[1])
    const base = [...gui.match(/VIDEO_DROP_SUFFIXES = \(([^)]*)\)/)[1].matchAll(/"(\.[a-z0-9]+)"/g)].map((m) => m[1])
    expect([...VIDEO_SUFFIXES].sort()).toEqual([...new Set([...base, ...extra])].sort())
  })
})

describe('VideoDropFeedback over a speaker card', () => {
  function cardUnderPointer() {
    const card = document.createElement('div')
    card.setAttribute('data-speaker-id', 'spk_a')
    document.body.appendChild(card)
    document.elementFromPoint = vi.fn(() => card)
    return card
  }

  it('marks the card and says which position the video will be used for', () => {
    const card = cardUnderPointer()
    render(<VideoDropFeedback opened={undefined} describeSpeaker={() => 'Left · Host'} />)
    drag('dragenter')
    expect(card.getAttribute('data-drop-target')).toBe('true')
    expect(screen.queryByText(/Left · Host/)).not.toBeNull()
  })

  it('un-marks the card when the drag leaves', () => {
    const card = cardUnderPointer()
    render(<VideoDropFeedback opened={undefined} describeSpeaker={() => 'Left · Host'} />)
    drag('dragenter')
    drag('dragleave')
    expect(card.getAttribute('data-drop-target')).not.toBe('true')
  })

  it('un-marks the card on drop', () => {
    const card = cardUnderPointer()
    render(<VideoDropFeedback opened={undefined} describeSpeaker={() => 'Left · Host'} />)
    drag('dragenter')
    drag('drop')
    expect(card.getAttribute('data-drop-target')).not.toBe('true')
  })
})
