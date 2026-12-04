/**
 * Containers the desktop scan opens: AVFoundation's own plus the ffmpeg fallback's. Mirrors
 * VIDEO_DROP_SUFFIXES in youthumber/gui.py; a test keeps the two in step. No .ts: that is
 * also TypeScript, and a dropped source file must not open the video scan.
 */
export const VIDEO_SUFFIXES = [
  '.mp4',
  '.mov',
  '.m4v',
  '.mkv',
  '.webm',
  '.avi',
  '.mts',
  '.m2ts',
  '.mpg',
  '.mpeg',
  '.wmv',
  '.flv',
  '.ogv',
  '.3gp',
  '.mxf',
  '.vob',
]

export function isVideoName(name: string): boolean {
  const lower = name.toLowerCase()
  return VIDEO_SUFFIXES.some((suffix) => lower.endsWith(suffix))
}
