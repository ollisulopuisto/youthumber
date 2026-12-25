/**
 * Everything the editor can do to a selection or a project, once. The keyboard, the
 * selection bar, the right-click menu and the command palette all list and run these, so
 * a command does the same thing, under the same name and key, wherever it is found.
 * The work itself is done by the editor's handlers, handed over in a CommandContext.
 */
import type { LayerId, ThumbnailProject } from '../../types/thumbnail'
import { nudgeOffset, shortcutTitle, type ShortcutId } from '../shortcuts/shortcuts'
import { customLayerName, getSpeaker, speakerLabel } from '../thumbnail/thumbnailState'
import { withDecorLayer } from '../thumbnail/decor'
import { findElement } from '../../data/elements'
import { t, translated } from '../../i18n/i18n'

/** What the editor knows when it decides which commands to offer. */
export interface CommandState {
  layerId: LayerId | null
  project: ThumbnailProject
  canUndo?: boolean
  canRedo?: boolean
  /** Whether this speaker's background is being removed right now. */
  isRemoving?: (id: LayerId) => boolean
}

/** The editor's handlers a command runs, plus the state it runs in. */
export interface CommandContext extends CommandState {
  /** The key that ran the command, for the arrow keys. */
  key?: string
  undo(): void
  redo(): void
  newProject(): void
  save(): void
  exportImage(): void
  openProjects(): void
  importVideo(): void
  toggleOrientation(): void
  matchHeadSizes(): void
  openHelp(): void
  openSettings(): void
  openPalette(): void
  addText(): void
  addElement(): void
  deselect(): void
  editText(layerId: LayerId): void
  showProperties(layerId: LayerId): void
  duplicate(layerId: LayerId): void
  remove(layerId: LayerId): void
  fitToHeadline(layerId: LayerId): void
  fitInside(layerId: LayerId): void
  checkPicture(): void
  toggleSafeAreas(): void
  setBehindText(layerId: LayerId, behind: boolean): void
  flip(layerId: LayerId): void
  resetPosition(layerId: LayerId): void
  resetMask(layerId: LayerId): void
  removeBackground(layerId: LayerId): void
  autoFrame(layerId: LayerId): void
  nudge(layerId: LayerId, dx: number, dy: number): void
  reorderLayers(order: LayerId[]): void
}

export interface Command {
  id: string
  /** The full name, in sentence case: `cmd.<id>` in the locale files. */
  label: string
  /** A name in components/Icon.jsx. */
  icon: string
  /** What the command does, in one sentence: the tooltip's second line, the palette and the shortcuts list. */
  hint: string
  shortcutId?: ShortcutId
  /**
   * selection: acts on the selected layer; on the selection bar, right-click menu and palette.
   * app: in the palette only. key: only reached by its key (arrows, ⌘K), never listed.
   */
  scope: 'selection' | 'app' | 'key'
  /** One of the few the selection bar shows, in list order. */
  onBar?: boolean
  danger?: boolean
  /** Other words the palette finds it by. */
  keywords?: string
  appliesTo(layerId: LayerId | null, project: ThumbnailProject): boolean
  /** Offered but greyed out when false. */
  isEnabled?(state: CommandState): boolean
  run(ctx: CommandContext): void
}

export type LayerKind = 'speaker' | 'headline' | 'text' | 'bug' | 'sticker' | 'decor' | 'background'

export function layerKind(layerId: LayerId | null, project: ThumbnailProject): LayerKind | null {
  if (!layerId) return null
  if (layerId === 'text') return 'headline'
  if (layerId === 'decor') return 'decor'
  if (layerId === 'background') return 'background'
  if (project.textLayers?.some((t) => t.id === layerId)) return 'text'
  if (project.bugs?.some((b) => b.id === layerId)) return 'bug'
  if (project.stickers?.some((s) => s.id === layerId)) return 'sticker'
  if (getSpeaker(project, layerId)) return 'speaker'
  return null
}

/** The layer's name: the one the user gave it in the layers list, else what it is or says. */
export function layerLabel(layerId: LayerId, project: ThumbnailProject): string {
  const custom = customLayerName(project, layerId)
  if (custom) return custom
  switch (layerKind(layerId, project)) {
    case 'speaker':
      return speakerLabel(project, layerId)
    case 'headline':
      return t('layers.headline')
    case 'text':
      return project.textLayers?.find((layer) => layer.id === layerId)?.text.split('\n')[0].trim() || t('common.text')
    case 'bug':
      return project.bugs?.find((b) => b.id === layerId)?.name || t('common.logo')
    case 'sticker':
      return findElement(project.stickers?.find((s) => s.id === layerId)?.elementId)?.name ?? t('common.element')
    case 'decor':
      return t('common.graphics')
    case 'background':
      return t('common.background')
    default:
      return ''
  }
}

const is =
  (...kinds: LayerKind[]) =>
  (layerId: LayerId | null, project: ThumbnailProject) =>
    kinds.includes(layerKind(layerId, project)!)

const speakerOf = (layerId: LayerId | null, project: ThumbnailProject) =>
  layerId ? getSpeaker(project, layerId) : undefined

const stickerOf = (layerId: LayerId | null, project: ThumbnailProject) =>
  project.stickers?.find((s) => s.id === layerId)

const isBehindText = (layerId: LayerId | null, project: ThumbnailProject) => {
  const order = project.layerOrder
  return order.indexOf(layerId!) < order.indexOf('text')
}

/**
 * The layer order with `layerId` swapped one place up (+1) or down (-1), or null when it
 * can't go further. Nothing goes below the background, which is drawn under everything.
 */
export function stepLayerOrder(layerOrder: LayerId[], layerId: LayerId, delta: 1 | -1): LayerId[] | null {
  const order = withDecorLayer(layerOrder) as LayerId[]
  const from = order.indexOf(layerId)
  const to = from + delta
  if (from < 0 || layerId === 'background' || to < 0 || to >= order.length || order[to] === 'background') {
    return null
  }
  const next = [...order]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

const nudge = (far: boolean) => (ctx: CommandContext) => {
  const offset = ctx.key ? nudgeOffset(ctx.key, far) : null
  if (offset && ctx.layerId) ctx.nudge(ctx.layerId, offset.dx, offset.dy)
}

const always = () => true
const movable = is('speaker', 'headline', 'text', 'bug', 'sticker')

/** In menu order. */
export const COMMANDS: Command[] = translated('cmd', [
  {
    id: 'editText',
    icon: 'rename',
    scope: 'selection',
    onBar: true,
    appliesTo: is('headline', 'text'),
    run: (ctx) => ctx.editText(ctx.layerId!),
  },
  {
    id: 'removeBackground',
    icon: 'cut',
    scope: 'selection',
    onBar: true,
    keywords: 'cutout',
    appliesTo: (id, project) => {
      const speaker = speakerOf(id, project)
      return !!speaker?.sourceImageUrl && !speaker.cutoutUrl
    },
    isEnabled: ({ layerId, isRemoving }) => !isRemoving?.(layerId!),
    run: (ctx) => ctx.removeBackground(ctx.layerId!),
  },
  {
    id: 'autoFrame',
    icon: 'scan-face',
    scope: 'selection',
    onBar: true,
    appliesTo: (id, project) => !!speakerOf(id, project)?.cutoutUrl,
    run: (ctx) => ctx.autoFrame(ctx.layerId!),
  },
  {
    id: 'duplicate',
    icon: 'copy',
    shortcutId: 'duplicate',
    scope: 'selection',
    onBar: true,
    keywords: 'copy',
    appliesTo: is('headline', 'text', 'bug', 'sticker'),
    run: (ctx) => ctx.duplicate(ctx.layerId!),
  },
  {
    id: 'delete',
    icon: 'trash',
    shortcutId: 'delete',
    scope: 'selection',
    onBar: true,
    danger: true,
    keywords: 'remove',
    // Texts, logos and elements are removed; a speaker keeps its slot and loses its photo.
    appliesTo: (id, project) =>
      is('text', 'bug', 'sticker')(id, project) || !!speakerOf(id, project)?.sourceImageUrl,
    run: (ctx) => ctx.remove(ctx.layerId!),
  },
  {
    id: 'fitToHeadline',
    icon: 'fit',
    scope: 'selection',
    onBar: true,
    appliesTo: (id, project) => !!findElement(stickerOf(id, project)?.elementId)?.fit,
    isEnabled: ({ project }) => project.text.visible,
    run: (ctx) => ctx.fitToHeadline(ctx.layerId!),
  },
  {
    id: 'fitInside',
    icon: 'shrink',
    scope: 'selection',
    keywords: 'shrink smaller',
    appliesTo: is('headline', 'text'),
    run: (ctx) => ctx.fitInside(ctx.layerId!),
  },
  {
    id: 'behindText',
    icon: 'send-to-back',
    scope: 'selection',
    onBar: true,
    appliesTo: (id, project) => !!stickerOf(id, project) && !isBehindText(id, project),
    run: (ctx) => ctx.setBehindText(ctx.layerId!, true),
  },
  {
    id: 'inFrontOfText',
    icon: 'bring-to-front',
    scope: 'selection',
    onBar: true,
    appliesTo: (id, project) => !!stickerOf(id, project) && isBehindText(id, project),
    run: (ctx) => ctx.setBehindText(ctx.layerId!, false),
  },
  {
    id: 'flip',
    icon: 'flip',
    scope: 'selection',
    onBar: true,
    keywords: 'mirror',
    appliesTo: (id, project) =>
      is('bug', 'sticker')(id, project) || !!speakerOf(id, project)?.sourceImageUrl,
    run: (ctx) => ctx.flip(ctx.layerId!),
  },
  {
    id: 'resetPosition',
    icon: 'reset',
    scope: 'selection',
    onBar: true,
    appliesTo: is('speaker'),
    run: (ctx) => ctx.resetPosition(ctx.layerId!),
  },
  {
    id: 'resetMask',
    icon: 'eraser',
    scope: 'selection',
    appliesTo: (id, project) => {
      const speaker = speakerOf(id, project)
      return !!(speaker?.maskUrl || speaker?.cutoutUrl)
    },
    run: (ctx) => ctx.resetMask(ctx.layerId!),
  },
  {
    id: 'bringForward',
    icon: 'up',
    shortcutId: 'bringForward',
    scope: 'selection',
    appliesTo: (id, project) => !!layerKind(id, project) && id !== 'background',
    isEnabled: ({ layerId, project }) => !!stepLayerOrder(project.layerOrder, layerId!, 1),
    run: (ctx) => {
      const order = stepLayerOrder(ctx.project.layerOrder, ctx.layerId!, 1)
      if (order) ctx.reorderLayers(order)
    },
  },
  {
    id: 'sendBackward',
    icon: 'older',
    shortcutId: 'sendBackward',
    scope: 'selection',
    appliesTo: (id, project) => !!layerKind(id, project) && id !== 'background',
    isEnabled: ({ layerId, project }) => !!stepLayerOrder(project.layerOrder, layerId!, -1),
    run: (ctx) => {
      const order = stepLayerOrder(ctx.project.layerOrder, ctx.layerId!, -1)
      if (order) ctx.reorderLayers(order)
    },
  },
  {
    id: 'properties',
    icon: 'inspector',
    scope: 'selection',
    keywords: 'settings more',
    appliesTo: (id, project) => !!layerKind(id, project),
    run: (ctx) => ctx.showProperties(ctx.layerId!),
  },
  {
    id: 'nudge',
    icon: 'move',
    shortcutId: 'nudge',
    scope: 'key',
    appliesTo: movable,
    run: nudge(false),
  },
  {
    id: 'nudgeFar',
    icon: 'move',
    shortcutId: 'nudgeFar',
    scope: 'key',
    appliesTo: movable,
    run: nudge(true),
  },
  {
    id: 'deselect',
    icon: 'select',
    shortcutId: 'deselect',
    scope: 'app',
    appliesTo: (id) => !!id,
    run: (ctx) => ctx.deselect(),
  },
  {
    id: 'undo',
    icon: 'undo',
    shortcutId: 'undo',
    scope: 'app',
    appliesTo: always,
    isEnabled: ({ canUndo }) => canUndo !== false,
    run: (ctx) => ctx.undo(),
  },
  {
    id: 'redo',
    icon: 'redo',
    shortcutId: 'redo',
    scope: 'app',
    appliesTo: always,
    isEnabled: ({ canRedo }) => canRedo !== false,
    run: (ctx) => ctx.redo(),
  },
  {
    id: 'addText',
    icon: 'type',
    scope: 'app',
    keywords: 'new',
    appliesTo: always,
    run: (ctx) => ctx.addText(),
  },
  {
    id: 'addElement',
    icon: 'shapes',
    scope: 'app',
    keywords: 'new sticker banner',
    appliesTo: always,
    run: (ctx) => ctx.addElement(),
  },
  {
    id: 'newProject',
    icon: 'file',
    shortcutId: 'newProject',
    scope: 'app',
    keywords: 'create blank start over',
    appliesTo: always,
    run: (ctx) => ctx.newProject(),
  },
  {
    id: 'save',
    icon: 'save',
    shortcutId: 'save',
    scope: 'app',
    appliesTo: always,
    run: (ctx) => ctx.save(),
  },
  {
    id: 'export',
    icon: 'export',
    shortcutId: 'export',
    scope: 'app',
    keywords: 'download image jpg png',
    appliesTo: always,
    run: (ctx) => ctx.exportImage(),
  },
  {
    id: 'projects',
    icon: 'folder',
    shortcutId: 'projects',
    scope: 'app',
    keywords: 'gallery load',
    appliesTo: always,
    run: (ctx) => ctx.openProjects(),
  },
  {
    id: 'importVideo',
    icon: 'import',
    scope: 'app',
    keywords: 'movie clip frames scan drop',
    appliesTo: always,
    run: (ctx) => ctx.importVideo(),
  },
  {
    id: 'toggleOrientation',
    icon: 'rotate',
    scope: 'app',
    keywords: 'portrait landscape vertical horizontal 9:16 16:9 rotate',
    appliesTo: always,
    run: (ctx) => ctx.toggleOrientation(),
  },
  {
    id: 'matchHeadSizes',
    icon: 'users',
    scope: 'app',
    keywords: 'scale heads faces same size equal',
    appliesTo: (_id, project) => project.speakers.filter((s) => s.sourceImageUrl).length >= 2,
    run: (ctx) => ctx.matchHeadSizes(),
  },
  {
    id: 'checkPicture',
    icon: 'check',
    scope: 'app',
    keywords: 'contrast legible readable small preview problems',
    appliesTo: always,
    run: (ctx) => ctx.checkPicture(),
  },
  {
    id: 'safeAreas',
    icon: 'frame',
    scope: 'app',
    keywords: 'zones duration length shorts covered overlay',
    appliesTo: always,
    run: (ctx) => ctx.toggleSafeAreas(),
  },
  {
    id: 'palette',
    icon: 'search',
    shortcutId: 'palette',
    scope: 'key',
    appliesTo: always,
    run: (ctx) => ctx.openPalette(),
  },
  {
    id: 'settings',
    icon: 'settings',
    shortcutId: 'settings',
    scope: 'app',
    keywords: 'preferences language density compact finnish suomi english',
    appliesTo: always,
    run: (ctx) => ctx.openSettings(),
  },
  {
    id: 'help',
    icon: 'keyboard',
    shortcutId: 'help',
    scope: 'app',
    keywords: 'help keys',
    appliesTo: always,
    run: (ctx) => ctx.openHelp(),
  },
] as Omit<Command, 'label' | 'hint'>[], { label: '', hint: '.hint' })

/** What can be done to `layerId`: the right-click menu, in order. */
export function commandsFor(layerId: LayerId | null, project: ThumbnailProject): Command[] {
  return COMMANDS.filter((c) => c.scope === 'selection' && c.appliesTo(layerId, project))
}

const BAR_SLOTS = 4

/** The selection bar: a few of commandsFor(), then Properties ("More…"). Empty when the layer has none. */
export function barCommands(layerId: LayerId | null, project: ThumbnailProject): Command[] {
  const commands = commandsFor(layerId, project)
  const onBar = commands.filter((c) => c.onBar).slice(0, BAR_SLOTS)
  if (!onBar.length) return []
  return [...onBar, ...commands.filter((c) => c.id === 'properties')]
}

/** Everything the palette offers: the selection's commands, then the app's. */
export function paletteCommands(layerId: LayerId | null, project: ThumbnailProject): Command[] {
  return [
    ...commandsFor(layerId, project),
    ...COMMANDS.filter((c) => c.scope === 'app' && c.appliesTo(layerId, project)),
  ]
}

const byShortcut = new Map(COMMANDS.filter((c) => c.shortcutId).map((c) => [c.shortcutId!, c]))
const byId = new Map(COMMANDS.map((c) => [c.id, c]))

export function commandForShortcut(id: ShortcutId): Command | undefined {
  return byShortcut.get(id)
}

/** Look up a command by its own id, for native menus that run a command with no shortcut. */
export function commandForId(id: string): Command | undefined {
  return byId.get(id)
}

/** A command's tooltip: 'Undo (⌘Z)', then the hint on a line of its own. */
export function commandTooltip(command: Command, label = command.label, mac?: boolean): string {
  const name = command.shortcutId ? shortcutTitle(command.shortcutId, label, mac) : label
  return `${name}\n${command.hint}`
}

export function isCommandEnabled(command: Command, state: CommandState): boolean {
  return command.isEnabled ? command.isEnabled(state) : true
}

/**
 * How well `query` matches `text`, higher is better, or null for no match. A run of the
 * query inside the text beats its letters scattered in order ("rbg" finds "Remove background").
 */
export function matchScore(text: string, query: string): number | null {
  const q = query.trim().toLowerCase()
  if (!q) return 0
  const words = text.toLowerCase()
  const at = words.indexOf(q)
  if (at >= 0) return 1000 - at + (at === 0 || words[at - 1] === ' ' ? 100 : 0)
  let score = 0
  let from = 0
  let last = -2
  for (const ch of q.replace(/\s+/g, '')) {
    const i = words.indexOf(ch, from)
    if (i < 0) return null
    if (i === last + 1) score += 3
    else if (i === 0 || words[i - 1] === ' ') score += 2
    last = i
    from = i + 1
  }
  return score
}

/** The palette's search: matching commands, best first, list order among equals. */
export function searchCommands(commands: Command[], query: string): Command[] {
  return commands
    .map((command, index) => {
      const label = matchScore(command.label, query)
      const keywords = command.keywords ? matchScore(command.keywords, query) : null
      // Words of the hint count only as they are written: scattered letters would match any sentence.
      const q = query.trim().toLowerCase()
      const inHint = command.hint.toLowerCase().indexOf(q)
      // A label match beats a keyword match, and both beat the hint.
      const score = label ?? (keywords !== null ? keywords - 2000 : inHint >= 0 ? -4000 - inHint : null)
      return { command, index, score }
    })
    .filter((r) => r.score !== null)
    .sort((a, b) => b.score! - a.score! || a.index - b.index)
    .map((r) => r.command)
}

/**
 * The index `step` (+1 or -1) away from `from` that the palette highlights next, wrapping at
 * the ends and skipping greyed-out commands. `from` when none is enabled.
 */
export function nextEnabledIndex(
  commands: Command[],
  from: number,
  step: 1 | -1,
  isEnabled: (command: Command) => boolean
): number {
  const n = commands.length
  for (let i = 1; i <= n; i++) {
    const index = (from + step * i + n * n) % n
    if (isEnabled(commands[index])) return index
  }
  return from
}
