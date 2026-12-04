import { describe, it, expect, afterEach, vi } from 'vitest'
import { speakerIdAt, createDropTargetMemory } from '../modules/video/dropTarget'

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function pointAt(el: Element | null) {
  document.elementFromPoint = vi.fn(() => el) as typeof document.elementFromPoint
}

describe('speakerIdAt', () => {
  it('finds the speaker card under the pointer, from any element inside it', () => {
    document.body.innerHTML = '<div data-speaker-id="spk_a"><button id="inner">Video</button></div>'
    pointAt(document.getElementById('inner'))
    expect(speakerIdAt(10, 20)).toBe('spk_a')
  })

  it('is null outside any speaker card', () => {
    document.body.innerHTML = '<div id="x">canvas</div>'
    pointAt(document.getElementById('x'))
    expect(speakerIdAt(10, 20)).toBeNull()
  })

  it('is null when nothing is under the pointer', () => {
    pointAt(null)
    expect(speakerIdAt(10, 20)).toBeNull()
  })
})

describe('drop target memory', () => {
  // The page sees where a file was dropped; the desktop shell reports the file's path a moment
  // later. The memory carries the card from the first to the second.
  it('hands over the remembered card once', () => {
    const memory = createDropTargetMemory()
    memory.remember('spk_a')
    expect(memory.take()).toBe('spk_a')
    expect(memory.take()).toBeNull()
  })

  it('forgets a card that was remembered too long ago', () => {
    let now = 1000
    const memory = createDropTargetMemory(() => now, 15000)
    memory.remember('spk_a')
    now += 15001
    expect(memory.take()).toBeNull()
  })

  it('a drop outside any card clears the earlier one', () => {
    const memory = createDropTargetMemory()
    memory.remember('spk_a')
    memory.remember(null)
    expect(memory.take()).toBeNull()
  })
})
