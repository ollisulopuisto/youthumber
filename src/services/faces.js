/** Face boxes from the local engine (Apple Vision, macOS only). */
import { parseErrorResponse, resolveBaseUrl } from './backend'
import { t } from '../i18n/i18n'

/** Normalised top-left `{ x, y, width, height }` boxes for every face in the image (a data URL). */
export async function detectFaces(imageUrl) {
  const response = await fetch(`${resolveBaseUrl()}/detect-faces`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageUrl }),
  })
  if (!response.ok) {
    throw new Error(t('service.facesFailed', { error: await parseErrorResponse(response) }))
  }
  return (await response.json()).faces
}
