import { describe, expect, it } from 'vitest'
import { computePersonFrame, computeFrameTransform } from '../modules/thumbnail/autoFrame'
import {
  autoPlaceSpeaker,
  applyLayout,
  createDefaultProject,
  currentLayout,
  nudgeLayer,
  placeSpeakerByHand,
  setSpeakerSource,
} from '../modules/thumbnail/thumbnailState'

const bbox = { width: 1000, height: 800, nx1: 0.6, ny1: 0.25, nx2: 0.8, ny2: 0.75 }
const other = { width: 3000, height: 4000, nx1: 0.1, ny1: 0.2, nx2: 0.5, ny2: 0.9 }

describe('person frame', () => {
  it('says where the person is on the canvas and how tall', () => {
    const t = { x: 600, y: 400, scaleX: 0.5, scaleY: 0.5, rotation: 0 }
    expect(computePersonFrame(bbox, t)).toEqual({ centerX: 700, centerY: 400, personHeight: 200 })
  })

  it.each([
    { rotation: 0, flipX: false },
    { rotation: 25, flipX: false },
    { rotation: -10, flipX: true },
  ])('puts another photo\'s person in the same place and size (%o)', (turn) => {
    const old = { x: 600, y: 400, scaleX: 0.5, scaleY: 0.5, ...turn }
    const frame = computePersonFrame(bbox, old)
    const placed = { ...old, ...computeFrameTransform(other, frame, old) }
    const now = computePersonFrame(other, placed)
    expect(now.centerX).toBeCloseTo(frame.centerX)
    expect(now.centerY).toBeCloseTo(frame.centerY)
    expect(now.personHeight).toBeCloseTo(frame.personHeight)
  })
})

describe('placedByHand', () => {
  const project = createDefaultProject('x', 2)
  const id = project.speakers[0].id
  const flag = (p) => !!p.speakers[0].placedByHand

  it('is set by moving, resizing and nudging', () => {
    expect(flag(project)).toBe(false)
    expect(flag(placeSpeakerByHand(project, id, { x: 1 }))).toBe(true)
    expect(flag(nudgeLayer(project, id, 5, 0))).toBe(true)
  })

  it('is not set by flipping or by a write that changes nothing', () => {
    expect(flag(placeSpeakerByHand(project, id, { flipX: true }))).toBe(false)
    expect(flag(placeSpeakerByHand(project, id, { ...project.speakers[0].transform }))).toBe(false)
  })

  it('is cleared by automatic placement, a layout and a new photo', () => {
    const moved = placeSpeakerByHand(project, id, { x: 1 })
    expect(flag(autoPlaceSpeaker(moved, id, { x: 2 }))).toBe(false)
    expect(flag(applyLayout(moved, currentLayout(moved)))).toBe(false)
    expect(flag(setSpeakerSource(moved, id, 'new'))).toBe(false)
  })
})
