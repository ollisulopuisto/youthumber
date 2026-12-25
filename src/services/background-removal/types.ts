export interface RemovalOptions {
  onProgress?: (progress: number, stage?: string) => void
}

export interface RemovalMetadata {
  backendId: string
  modelId?: string
  executionTimeMs?: number
  cached?: boolean
}

/** Every picture is a data URL. */
export interface RemovalResult {
  image: string
  mask: string
  /** Mask that also keeps objects near the person (mic stand, chair), if the engine made one. */
  objectsMask?: string | null
  source?: string
  metadata?: RemovalMetadata
}

export interface BackgroundRemover {
  readonly id: string
  isAvailable(): Promise<boolean>
  remove(image: string, options?: RemovalOptions): Promise<RemovalResult>
}
