import type { BackgroundRemover, RemovalOptions, RemovalResult } from './types'

// A full-HD cutout PNG plus its masks is 5–10 MB of data URL; this holds the last
// handful of removals (a re-run on the same photo is free) without the cache itself
// growing into hundreds of MB over a long session.
const DEFAULT_MAX_BYTES = 64 * 1024 * 1024

/**
 * Generates a simple 32-bit FNV-1a hash string for fast cache key generation
 */
function fastHash(str: string): string {
  let hash = 2166136261
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

/** The whole of a long data URL is hashed: its length and ends can match another photo's. */
function cacheKey(source: string): string {
  return source.length > 512 ? `str_${source.length}_${fastHash(source)}` : source
}

/** What a cached result costs to keep: its cutout and masks. */
function resultBytes(result: RemovalResult): number {
  return result.image.length + result.mask.length + (result.objectsMask?.length ?? 0)
}

export class CachedBackgroundRemover implements BackgroundRemover {
  readonly id: string
  private readonly inner: BackgroundRemover
  private readonly cache: Map<string, RemovalResult> = new Map()
  private readonly maxCacheEntries: number
  private readonly maxCacheBytes: number
  private cacheBytes = 0

  constructor(inner: BackgroundRemover, maxEntries = 50, maxBytes = DEFAULT_MAX_BYTES) {
    this.inner = inner
    this.id = `cached-${inner.id}`
    this.maxCacheEntries = maxEntries
    this.maxCacheBytes = maxBytes
  }

  async isAvailable(): Promise<boolean> {
    return this.inner.isAvailable()
  }

  private evict(key: string): void {
    const entry = this.cache.get(key)
    if (!entry) return
    this.cache.delete(key)
    this.cacheBytes -= resultBytes(entry)
  }

  async remove(image: string, options: RemovalOptions = {}): Promise<RemovalResult> {
    const key = cacheKey(image)

    const cached = this.cache.get(key)
    if (cached) {
      // Re-insert so eviction is least-recently-used.
      this.cache.delete(key)
      this.cache.set(key, cached)
      return {
        ...cached,
        source: image,
        metadata: {
          ...cached.metadata,
          backendId: cached.metadata?.backendId ?? this.inner.id,
          cached: true,
        },
      }
    }

    const result = await this.inner.remove(image, options)

    // The source photo is the caller's to keep; caching it too would pin every
    // photo ever cut out, even after it left the project.
    const stored: RemovalResult = { ...result }
    delete stored.source
    const bytes = resultBytes(stored)

    // Evict oldest entries until the new one fits (by count and by size).
    while (
      this.cache.size > 0 &&
      (this.cache.size >= this.maxCacheEntries || this.cacheBytes + bytes > this.maxCacheBytes)
    ) {
      this.evict(this.cache.keys().next().value!)
    }

    this.cache.set(key, stored)
    this.cacheBytes += bytes
    return result
  }
}
