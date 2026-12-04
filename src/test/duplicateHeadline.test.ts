import { describe, it, expect } from 'vitest'
import {
  createDefaultProject,
  addTextLayer,
  createTextLayer,
  duplicateTextLayer,
  updateTextLayer,
} from '../modules/thumbnail/thumbnailState'

describe('duplicateTextLayer', () => {
  it('copies the headline into a new extra text with the same look', () => {
    let p = createDefaultProject('T')
    p = updateTextLayer(p, { text: 'BIG NEWS', fillColor: '#ff0000', fontSize: 120, strokeWidth: 6 })
    const next = duplicateTextLayer(p, 'text', 'txt_copy')
    const copy = next.textLayers?.find((t) => t.id === 'txt_copy')
    expect(copy).toBeDefined()
    expect(copy).toMatchObject({ text: 'BIG NEWS', fillColor: '#ff0000', fontSize: 120, strokeWidth: 6, visible: true })
  })

  it('offsets the copy so it does not hide the original', () => {
    const p = createDefaultProject('T')
    const copy = duplicateTextLayer(p, 'text', 'txt_copy').textLayers!.find((t) => t.id === 'txt_copy')!
    expect(copy.transform.x).toBe(p.text.transform.x + 30)
    expect(copy.transform.y).toBe(p.text.transform.y + 30)
  })

  it('places the copy right above the headline and leaves the headline alone', () => {
    const p = createDefaultProject('T')
    const next = duplicateTextLayer(p, 'text', 'txt_copy')
    const order = next.layerOrder
    expect(order.indexOf('txt_copy')).toBe(order.indexOf('text') + 1)
    expect(next.text).toEqual(p.text)
    expect(order.length).toBe(p.layerOrder.length + 1)
  })

  it('still duplicates an extra text, right above it', () => {
    let p = createDefaultProject('T')
    p = addTextLayer(p, createTextLayer(p, 'txt_a'))
    const next = duplicateTextLayer(p, 'txt_a', 'txt_b')
    expect(next.textLayers!.map((t) => t.id)).toEqual(['txt_a', 'txt_b'])
    expect(next.layerOrder.indexOf('txt_b')).toBe(next.layerOrder.indexOf('txt_a') + 1)
  })

  it('does nothing for a layer that is not a text', () => {
    const p = createDefaultProject('T')
    expect(duplicateTextLayer(p, 'decor', 'txt_x')).toBe(p)
    expect(duplicateTextLayer(p, 'nope', 'txt_x')).toBe(p)
  })
})
