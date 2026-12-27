import { layerLabel } from '../commands/commands'
import { t } from '../../i18n/i18n'
import { withDecorLayer } from './decor'
import type { LayerId, ThumbnailProject } from '../../types/thumbnail'

/** Deep equality that skips what the two states share, so photos in data URLs cost nothing. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

/** What each layer in the list is made of. */
function layersOf(project: ThumbnailProject): Map<LayerId, unknown> {
  const items = [...project.speakers, ...(project.textLayers ?? []), ...(project.bugs ?? []), ...(project.stickers ?? [])]
  const own: Record<string, unknown> = { text: project.text, decor: project.decor, background: project.background }
  for (const item of items) own[item.id] = item
  return new Map((withDecorLayer(project.layerOrder) as LayerId[]).map((id) => [id, [own[id], project.layerNames?.[id]]]))
}

const MOST_NAMES = 3

/** The step from `older` to `newer` in words, and the layers it touched. */
export function stepChange(older: ThumbnailProject, newer: ThumbnailProject): { what: string; layers: LayerId[] } {
  const [before, after] = [layersOf(older), layersOf(newer)]
  const names = (ids: LayerId[], project: ThumbnailProject) =>
    ids.length > MOST_NAMES ? t('step.layers', { count: ids.length }) : ids.map((id) => layerLabel(id, project)).join(', ')

  const added = [...after.keys()].filter((id) => !before.has(id))
  const removed = [...before.keys()].filter((id) => !after.has(id))
  const changed = [...after.keys()].filter((id) => before.has(id) && !same(before.get(id), after.get(id)))
  const layers = [...added, ...removed, ...changed]
  if (added.length) return { what: t('step.added', { names: names(added, newer) }), layers }
  if (removed.length) return { what: t('step.removed', { names: names(removed, older) }), layers }
  if (changed.length) return { what: t('step.changed', { names: names(changed, newer) }), layers }
  if (!same([...before.keys()], [...after.keys()])) return { what: t('step.order'), layers }
  return { what: t('step.picture'), layers }
}
