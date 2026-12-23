import type { BackgroundRemover, ImageSource, RemovalOptions, RemovalResult } from './types'
import { t } from '../../i18n/i18n'

export class ImglyBackgroundRemover implements BackgroundRemover {
  readonly id = 'imgly-wasm'
  get name() {
    return t('remover.builtIn')
  }

  async isAvailable(): Promise<boolean> {
    return typeof window !== 'undefined'
  }

  async remove(image: ImageSource, options: RemovalOptions = {}): Promise<RemovalResult> {
    const { onProgress, signal } = options
    const startTime = Date.now()

    if (signal?.aborted) {
      throw new DOMException('Removal aborted', 'AbortError')
    }

    // Prepare image as Blob or URL
    let inputSource: Blob | string = image as any
    if (typeof image === 'string' && image.startsWith('data:')) {
      const resp = await fetch(image)
      inputSource = await resp.blob()
    }

    onProgress?.(10, t('remover.loading'))

    // Loaded on first use: the library and its ONNX runtime are ~1 MB of startup parse.
    const { removeBackground, segmentForeground } = await import('@imgly/background-removal')

    // Run background removal
    const cutoutBlob = await removeBackground(inputSource as any, {
      progress: (_key: string, current: number, total: number) => {
        if (total > 0) {
          const pct = Math.min(95, Math.round((current / total) * 100))
          onProgress?.(pct, t('remover.processing'))
        }
      },
    })

    // Extract alpha mask
    let maskBlob: Blob
    try {
      maskBlob = await segmentForeground(inputSource as any)
    } catch {
      // Fallback: If mask separation fails, use cutout blob
      maskBlob = cutoutBlob
    }

    onProgress?.(100, t('remover.complete'))

    return {
      image: cutoutBlob,
      mask: maskBlob,
      source: image,
      metadata: {
        backendId: this.id,
        modelId: 'isnet-general-use',
        executionTimeMs: Date.now() - startTime,
      },
    }
  }
}
