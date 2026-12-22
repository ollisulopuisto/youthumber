// Selkeä: undo, don't ask. Deleting a project or a show preset happens at once, and Undo in the
// message writes back exactly what was there.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Toasts from '../components/Toasts'
import ProjectGalleryModal from '../components/ThumbnailEditor/ProjectGalleryModal'
import ShowPresetModal from '../components/ThumbnailEditor/ShowPresetModal'
import { clearToasts } from '../services/toasts'

const project = { id: 'p1', name: 'Episode 1', updatedAt: '2026-12-01T10:00:00.000Z', speakers: [] }
const preset = {
  id: 'show-1',
  name: 'My show',
  speakerCount: 2,
  background: { color: '#000000' },
  text: { fontFamily: 'Impact', fillColor: '#ffffff' },
}
const store = vi.hoisted(() => ({ projects: new Map(), shows: new Map() }))

vi.mock('../modules/thumbnail/thumbnailStorage', () => ({
  listStoredProjects: vi.fn(async () => [...store.projects.values()]),
  loadProjectFromStorage: vi.fn(async (id) => store.projects.get(id) ?? null),
  deleteStoredProject: vi.fn(async (id) => void store.projects.delete(id)),
  saveProjectToStorage: vi.fn(async (p) => void store.projects.set(p.id, p)),
  exportProjectToJSON: vi.fn(),
  importProjectFromJSON: vi.fn(),
}))
vi.mock('../modules/shows/showPreferences', () => ({
  loadShowPresetsPersistent: vi.fn(async () => [...store.shows.values()]),
  saveShowPresetPersistent: vi.fn(async (s) => void store.shows.set(s.id, s)),
  deleteShowPresetPersistent: vi.fn(async (id) => void store.shows.delete(id)),
  createShowPresetFromProject: vi.fn((name) => ({ ...preset, name, speakerCount: 4 })),
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container, root
const open = (element) => act(async () => root.render(h('div', null, element, h(Toasts))))
const button = (name) =>
  [...container.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === name)
const click = (name) => act(async () => button(name).click())

beforeEach(() => {
  store.projects = new Map([['p1', project]])
  store.shows = new Map([['show-1', preset]])
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(() => {
  act(() => clearToasts())
  act(() => root.unmount())
  container.remove()
})

it('deletes a project without asking and brings it back with Undo', async () => {
  await open(h(ProjectGalleryModal, { currentProjectId: null, onLoadProject: vi.fn(), onClose: vi.fn() }))
  await click('Delete Episode 1')
  expect(store.projects.size).toBe(0)
  expect(container.querySelector('[role="status"]').textContent).toContain('Deleted “Episode 1”')
  await click('Undo')
  expect(store.projects.get('p1')).toBe(project)
  expect(button('Delete Episode 1')).toBeTruthy()
})

it('deletes a show preset without asking and brings it back with Undo', async () => {
  await open(h(ShowPresetModal, { currentProject: project, onApplyShow: vi.fn(), onClose: vi.fn() }))
  await click('Delete My show')
  expect(store.shows.size).toBe(0)
  await click('Undo')
  expect(store.shows.get('show-1')).toEqual(preset)
})

it('replaces the style of a show preset at once and puts the old one back with Undo', async () => {
  await open(h(ShowPresetModal, { currentProject: project, onApplyShow: vi.fn(), onClose: vi.fn() }))
  await click('Update')
  expect(store.shows.get('show-1').speakerCount).toBe(4)
  await click('Undo')
  expect(store.shows.get('show-1')).toEqual(preset)
})
