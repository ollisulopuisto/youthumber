import { describe, it, expect, vi } from 'vitest'
import { CachedBackgroundRemover } from '../services/background-removal/CachedBackgroundRemover'

/** Answers with pictures of a known size, named after the photo. */
const engine = () => ({
  id: 'engine',
  isAvailable: async () => true,
  remove: vi.fn(async (image: string) => ({
    image: `cutout-${image.slice(0, 20)}`.padEnd(1000, 'x'),
    mask: `mask-${image.slice(0, 20)}`.padEnd(500, 'x'),
    source: image,
  })),
})

describe('CachedBackgroundRemover', () => {
  it('asks the engine once for the same photo', async () => {
    const inner = engine()
    const remover = new CachedBackgroundRemover(inner)

    const first = await remover.remove('photo')
    const second = await remover.remove('photo')

    expect(inner.remove).toHaveBeenCalledTimes(1)
    expect(first.metadata?.cached).toBeFalsy()
    expect(second.image).toBe(first.image)
    expect(second.metadata).toEqual({ backendId: 'engine', cached: true })
  })

  it('drops the oldest results once the cutouts it holds exceed the byte budget', async () => {
    // Each removal of a new photo adds a multi-MB cutout; over a session that added up.
    const inner = engine()
    const remover = new CachedBackgroundRemover(inner, 50, 3200)
    for (const photo of ['photo1', 'photo2', 'photo3']) await remover.remove(photo)
    inner.remove.mockClear()

    await remover.remove('photo2')
    await remover.remove('photo3')
    expect(inner.remove).not.toHaveBeenCalled()
    await remover.remove('photo1')
    expect(inner.remove).toHaveBeenCalledTimes(1)
  })

  it('does not count the source photo, but still returns it on a hit', async () => {
    const inner = engine()
    // Room for one result, not for a photo beside it.
    const remover = new CachedBackgroundRemover(inner, 50, 3200)
    const photo = 'data:image/png;base64,' + 'p'.repeat(5000)

    await remover.remove(photo)
    await remover.remove('another')
    const hit = await remover.remove(photo)

    expect(inner.remove).toHaveBeenCalledTimes(2)
    expect(hit.source).toBe(photo)
  })

  it('never gives one photo the cutout of another that only looks alike from outside', async () => {
    const inner = engine()
    const remover = new CachedBackgroundRemover(inner)
    // Same length, start and end.
    const url = (middle: string) => `data:image/png;base64,${'A'.repeat(400)}${middle}${'A'.repeat(400)}`

    await remover.remove(url('host'))
    await remover.remove(url('gues'))

    expect(inner.remove).toHaveBeenCalledTimes(2)
  })
})
