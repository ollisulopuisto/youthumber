import { CachedBackgroundRemover } from './CachedBackgroundRemover'
import { LocalCoreMLRemover } from './LocalCoreMLRemover'

/** Makes the cutouts: the app's own engine (youthumber/matting.py, segmentation.py). */
export const backgroundRemover = new CachedBackgroundRemover(new LocalCoreMLRemover())
