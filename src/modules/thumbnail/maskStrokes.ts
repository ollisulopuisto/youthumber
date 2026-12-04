/** One brush stroke on the manual mask layer, in photo pixels. */
export interface MaskStroke {
  mode: 'erase' | 'restore'
  /** Brush diameter in photo pixels. */
  size: number
  points: { x: number; y: number }[]
}

/**
 * Strokes with undo and redo. The mask layer is redrawn from these, so undo never needs a
 * full-size snapshot per step.
 */
export function createStrokeHistory() {
  // Each state is the full stroke list at that point; strokes are small, lists are shared by reference.
  let states: MaskStroke[][] = [[]]
  let index = 0

  const commit = (next: MaskStroke[]) => {
    states = [...states.slice(0, index + 1), next]
    index = states.length - 1
  }

  return {
    strokes: () => states[index],
    push: (stroke: MaskStroke) => commit([...states[index], stroke]),
    undo: () => {
      if (index > 0) index -= 1
    },
    redo: () => {
      if (index < states.length - 1) index += 1
    },
    canUndo: () => index > 0,
    canRedo: () => index < states.length - 1,
  }
}
