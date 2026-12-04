/** The speaker card under a screen point, found through the `data-speaker-id` on the card. */
export function speakerIdAt(x: number, y: number): string | null {
  const element = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null
  const card = element?.closest('[data-speaker-id]')
  return card?.getAttribute('data-speaker-id') ?? null
}

/**
 * The page sees where a file was dropped; the desktop shell reports the file's path a moment
 * later. This carries the card from the first to the second, once, and not for long.
 */
export function createDropTargetMemory(now: () => number = Date.now, ttlMs = 15000) {
  let remembered: { id: string; at: number } | null = null
  return {
    remember(id: string | null) {
      remembered = id ? { id, at: now() } : null
    },
    take(): string | null {
      const found = remembered && now() - remembered.at <= ttlMs ? remembered.id : null
      remembered = null
      return found
    },
  }
}
