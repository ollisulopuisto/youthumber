import { useEffect, useState } from 'react'
import Icon from '../Icon'
import ElementPreview from './ElementPreview'
import { layerKind } from '../../modules/commands/commands'
import { cssGradient } from '../../modules/thumbnail/backgroundRender'
import { drawLayerPicture } from '../../modules/thumbnail/layerPicture'

const LAYER_ICONS = { speaker: 'user', headline: 'type', text: 'type', bug: 'badge', background: 'image' }
const SETTLE_MS = 200 // a mask slider makes a new cutout at every step

/** A photo or cutout made small; null until it is ready, or when it cannot be read. */
function useSmallPicture(url, crop) {
  const [small, setSmall] = useState(null)
  const cut = crop ? JSON.stringify(crop) : ''
  useEffect(() => {
    if (!url) return undefined
    let current = true
    const timer = setTimeout(() => {
      drawLayerPicture(url, cut ? JSON.parse(cut) : undefined).then(
        (src) => current && setSmall(src),
        () => current && setSmall(null)
      )
    }, SETTLE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [url, cut])
  return url ? small : null
}

/** What the layer looks like, at the start of its row; its kind's icon where there is no picture. */
function LayerPicture({ layerId, project }) {
  const kind = layerKind(layerId, project)
  const speaker = kind === 'speaker' && project.speakers.find((s) => s.id === layerId)
  const bug = kind === 'bug' && project.bugs.find((b) => b.id === layerId)
  const sticker = kind === 'sticker' && project.stickers.find((s) => s.id === layerId)
  const background = kind === 'background' && project.background
  const photo = background?.type === 'image' && background.imageUrl

  const small = useSmallPicture(speaker ? speaker.cutoutUrl || speaker.sourceImageUrl : photo || null, speaker?.crop)

  let picture = null
  let fill
  if (small) picture = <img src={small} alt="" className="w-full h-full object-contain" />
  else if (bug) picture = <img src={bug.imageUrl} alt="" className="w-full h-full object-contain" />
  else if (sticker) picture = <ElementPreview elementId={sticker.elementId} colors={sticker.colors} text={sticker.text} />
  else if (background?.type === 'solid') fill = background.color
  else if (background?.type === 'gradient' && background.gradient) fill = cssGradient(background.gradient)

  const framed = picture || fill
  return (
    <span
      data-layer-picture={framed ? 'picture' : 'icon'}
      aria-hidden="true"
      style={fill ? { background: fill } : undefined}
      className={`w-12 h-(--control-h) shrink-0 flex items-center justify-center overflow-hidden rounded-sm ${
        framed ? 'border border-line-subtle bg-surface-sunken' : ''
      }`}
    >
      {picture ?? (fill ? null : <Icon name={LAYER_ICONS[kind] ?? 'shapes'} />)}
    </span>
  )
}

export default LayerPicture
