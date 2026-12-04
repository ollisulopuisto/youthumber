import { describe, it, expect } from 'vitest'
import {
  createDefaultProject,
  setSpeakerSource,
  setSpeakerCutout,
  setSpeakerManualMask,
  setSpeakerManualMaskEnabled,
  clearSpeakerImage,
  activeManualMaskUrl,
} from '../modules/thumbnail/thumbnailState'
import { applyManualEdits } from '../services/background-removal/composite'

function withCutout() {
  let project = createDefaultProject()
  const id = project.speakers[0].id
  project = setSpeakerSource(project, id, 'photo1')
  project = setSpeakerCutout(project, id, 'cutout1', 'mask1')
  return { project, id }
}

describe('Manual mask layer (state)', () => {
  it('stores the painted layer and switches it on', () => {
    const { project, id } = withCutout()
    const next = setSpeakerManualMask(project, id, 'manual1')
    expect(next.speakers[0].manualMaskUrl).toBe('manual1')
    expect(activeManualMaskUrl(next.speakers[0])).toBe('manual1')
  })

  it('can be toggled off without losing the painted layer', () => {
    const { project, id } = withCutout()
    let next = setSpeakerManualMask(project, id, 'manual1')
    next = setSpeakerManualMaskEnabled(next, id, false)
    expect(next.speakers[0].manualMaskUrl).toBe('manual1')
    expect(activeManualMaskUrl(next.speakers[0])).toBeNull()
    next = setSpeakerManualMaskEnabled(next, id, true)
    expect(activeManualMaskUrl(next.speakers[0])).toBe('manual1')
  })

  it('painting again switches a disabled layer back on', () => {
    const { project, id } = withCutout()
    let next = setSpeakerManualMask(project, id, 'manual1')
    next = setSpeakerManualMaskEnabled(next, id, false)
    next = setSpeakerManualMask(next, id, 'manual2')
    expect(activeManualMaskUrl(next.speakers[0])).toBe('manual2')
  })

  it('removing the layer clears it', () => {
    const { project, id } = withCutout()
    const next = setSpeakerManualMask(setSpeakerManualMask(project, id, 'manual1'), id, null)
    expect(next.speakers[0].manualMaskUrl ?? null).toBeNull()
    expect(activeManualMaskUrl(next.speakers[0])).toBeNull()
  })

  it('a new automatic removal keeps the hand edits', () => {
    const { project, id } = withCutout()
    const edited = setSpeakerManualMask(project, id, 'manual1')
    const rerun = setSpeakerCutout(edited, id, 'cutout2', 'mask2')
    expect(rerun.speakers[0].maskUrl).toBe('mask2')
    expect(rerun.speakers[0].manualMaskUrl).toBe('manual1')
  })

  it('a different photo or a cleared photo drops the hand edits', () => {
    const { project, id } = withCutout()
    const edited = setSpeakerManualMask(project, id, 'manual1')
    expect(setSpeakerSource(edited, id, 'photo2').speakers[0].manualMaskUrl ?? null).toBeNull()
    expect(clearSpeakerImage(edited, id).speakers[0].manualMaskUrl ?? null).toBeNull()
  })
})

describe('applyManualEdits', () => {
  const mask = new Uint8ClampedArray([
    200, 200, 200, 255, // kept
    200, 200, 200, 255, // kept
    10, 10, 10, 255, // cut away
    100, 100, 100, 255, // half
  ])

  it('erases where painted with value 0 at full coverage', () => {
    const edit = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    const out = applyManualEdits(mask, edit)
    expect(out[0]).toBe(0)
    expect(out[4]).toBe(200) // untouched pixel
  })

  it('restores where painted with value 255', () => {
    const edit = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 0])
    const out = applyManualEdits(mask, edit)
    expect(out[8]).toBe(255)
  })

  it('blends by coverage for soft brush edges', () => {
    const edit = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 128])
    const out = applyManualEdits(mask, edit)
    expect(out[12]).toBe(50) // 100 * (1 - 128/255) rounded
  })

  it('keeps the mask opaque in the alpha channel and leaves green and blue equal to red', () => {
    const edit = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0])
    const out = applyManualEdits(mask, edit)
    for (const p of [0, 4]) {
      expect(out[p + 1]).toBe(out[p])
      expect(out[p + 2]).toBe(out[p])
      expect(out[p + 3]).toBe(255)
    }
    expect(out[4]).toBe(255)
  })
})
