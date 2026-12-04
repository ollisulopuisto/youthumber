import { describe, it, expect } from 'vitest'
import { createStrokeHistory, type MaskStroke } from '../modules/thumbnail/maskStrokes'

const stroke = (n: number): MaskStroke => ({ mode: 'erase', size: n, points: [{ x: n, y: n }] })

describe('mask stroke history', () => {
  it('starts empty and cannot undo or redo', () => {
    const h = createStrokeHistory()
    expect(h.strokes()).toEqual([])
    expect(h.canUndo()).toBe(false)
    expect(h.canRedo()).toBe(false)
  })

  it('undo removes the last stroke and redo brings it back', () => {
    const h = createStrokeHistory()
    h.push(stroke(1))
    h.push(stroke(2))
    h.undo()
    expect(h.strokes().map((s) => s.size)).toEqual([1])
    expect(h.canRedo()).toBe(true)
    h.redo()
    expect(h.strokes().map((s) => s.size)).toEqual([1, 2])
  })

  it('a new stroke after an undo drops the redo branch', () => {
    const h = createStrokeHistory()
    h.push(stroke(1))
    h.push(stroke(2))
    h.undo()
    h.push(stroke(3))
    expect(h.canRedo()).toBe(false)
    expect(h.strokes().map((s) => s.size)).toEqual([1, 3])
  })

  it('clear removes strokes and can be undone as one step', () => {
    const h = createStrokeHistory()
    h.push(stroke(1))
    h.push(stroke(2))
    h.clear()
    expect(h.strokes()).toEqual([])
    h.undo()
    expect(h.strokes().map((s) => s.size)).toEqual([1, 2])
  })

  it('undo and redo with nothing to do are harmless', () => {
    const h = createStrokeHistory()
    h.undo()
    h.redo()
    expect(h.strokes()).toEqual([])
  })
})
