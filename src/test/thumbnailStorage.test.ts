import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  saveProjectToStorage,
  loadProjectFromStorage,
  listStoredProjects,
  deleteStoredProject,
  exportProjectToJSON,
  importProjectFromJSON,
  migrateProject,
} from '../modules/thumbnail/thumbnailStorage'
import {
  createDefaultProject,
  setSpeakerSource,
  PROJECT_VERSION,
} from '../modules/thumbnail/thumbnailState'
import { getDefaultLayout } from '../modules/thumbnail/layouts'

function v1Speaker(id: 'speaker1' | 'speaker2', overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: id === 'speaker1' ? 'Speaker 1' : 'Speaker 2',
    sourceImageUrl: null,
    maskUrl: null,
    cutoutUrl: null,
    isProcessing: false,
    processingProgress: 0,
    error: null,
    visible: true,
    transform: { x: id === 'speaker1' ? 350 : 930, y: 420, scaleX: 0.9, scaleY: 0.9, rotation: 0 },
    ...overrides,
  }
}

function v1Project(speaker2Overrides: Record<string, unknown> = {}) {
  return {
    id: 'proj_old',
    name: 'Old Episode',
    createdAt: '2026-09-12T10:00:00.000Z',
    updatedAt: '2026-09-12T10:00:00.000Z',
    version: 1,
    canvas: { width: 1280, height: 720 },
    background: { type: 'solid', color: '#111827', imageUrl: null, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1 } },
    speaker1: v1Speaker('speaker1', { sourceImageUrl: 'host-photo', cutoutUrl: 'host-cutout' }),
    speaker2: v1Speaker('speaker2', speaker2Overrides),
    text: { text: 'Old title', fontFamily: 'Montserrat', fontSize: 64, fontWeight: 'bold', textAlign: 'center', fillColor: '#FFF', transform: { x: 640, y: 110, scaleX: 1, scaleY: 1, rotation: 0 }, visible: true },
    layerOrder: ['background', 'speaker2', 'speaker1', 'text'],
  }
}

describe('Thumbnail Storage & Serialization', () => {
  beforeEach(async () => {
    localStorage.clear()
    for (const { id } of await listStoredProjects()) await deleteStoredProject(id)
  })

  it('saves and reloads a project from storage without loss of properties', async () => {
    let project = createDefaultProject('Episode 42')
    const id = project.speakers[0].id
    project = setSpeakerSource(project, id, 'data:image/jpeg;base64,speakerPhoto')

    await saveProjectToStorage(project)
    const loaded = await loadProjectFromStorage(project.id)

    expect(loaded).toEqual(project)
  })

  it('lists stored projects sorted by recent update', async () => {
    const p1 = createDefaultProject('Project 1')
    p1.updatedAt = '2026-09-10T10:00:00.000Z'
    const p2 = createDefaultProject('Project 2')
    p2.updatedAt = '2026-09-12T10:00:00.000Z'

    await saveProjectToStorage(p1)
    await saveProjectToStorage(p2)

    const list = await listStoredProjects()
    expect(list.length).toBe(2)
    expect(list[0].id).toBe(p2.id)
  })

  it('deletes stored project', async () => {
    const p = createDefaultProject('To Delete')
    await saveProjectToStorage(p)
    await deleteStoredProject(p.id)
    expect(await loadProjectFromStorage(p.id)).toBeNull()
    expect(await listStoredProjects()).toEqual([])
  })

  it('stores projects far larger than the localStorage quota', async () => {
    const project = createDefaultProject('Big')
    const photo = `data:image/png;base64,${'A'.repeat(12 * 1024 * 1024)}`
    await saveProjectToStorage(setSpeakerSource(project, project.speakers[0].id, photo))
    const loaded = await loadProjectFromStorage(project.id)
    expect(loaded?.speakers[0].sourceImageUrl).toHaveLength(photo.length)
  })

  it('exports and imports project as JSON string', () => {
    const project = createDefaultProject('Exportable')
    expect(importProjectFromJSON(exportProjectToJSON(project))).toEqual(project)
  })

  it('throws helpful error on invalid JSON import', () => {
    expect(() => importProjectFromJSON('{ invalid json')).toThrow(/not a (YouThumber )?project file/)
    expect(() => importProjectFromJSON('{"id": "x"}')).toThrow(/not a (YouThumber )?project file/)
  })

  it('refuses a file whose parts are not what the editor expects', () => {
    // A name that is no text was saved, and then crashed the list of projects every time.
    const project = createDefaultProject()
    const file = (more: object) => () => importProjectFromJSON(JSON.stringify({ ...project, ...more }))
    expect(file({ name: { a: 1 } })).toThrow(/not a (YouThumber )?project file/)
    expect(file({ id: 7 })).toThrow(/not a (YouThumber )?project file/)
    expect(file({ speakers: ['x'] })).toThrow(/not a (YouThumber )?project file/)
    expect(file({ speakers: [{ ...project.speakers[0], name: 5 }] })).toThrow(/not a (YouThumber )?project file/)
    expect(file({ layerOrder: [{}] })).toThrow(/not a (YouThumber )?project file/)
    expect(file({ updatedAt: { a: 1 } })().updatedAt).toEqual(expect.any(String))
  })

  it('refuses pictures that are not in the file itself', () => {
    // Opening it would tell the picture's server who opened it, and when.
    const project = createDefaultProject()
    const url = 'https://tracker.example/x.png'
    const file = (more: object) => () => importProjectFromJSON(JSON.stringify({ ...project, ...more }))
    expect(file({ background: { ...project.background, type: 'image', imageUrl: url } })).toThrow(/pictures/)
    expect(file({ speakers: [{ ...project.speakers[0], maskUrl: '//tracker.example/x.png' }] })).toThrow(/pictures/)
    expect(file({ bugs: [{ id: 'bug_1', name: 'x', imageUrl: url }] })).toThrow(/pictures/)
    expect(file({ background: { ...project.background, imageUrl: 'data:image/png;base64,AA==' } })).not.toThrow()
  })

  describe('names given by the app', () => {
    const named = (names: string[], version: number) => {
      const project = createDefaultProject('Old', names.length)
      return { ...project, version, speakers: project.speakers.map((s, i) => ({ ...s, name: names[i] })) }
    }
    const names = (raw: unknown) => migrateProject(raw).speakers.map((s) => s.name)

    it('do not say who is a host or a guest in an older project, in either language', () => {
      expect(names(named(['Host', 'Guest', 'Guest 2', 'Guest 3'], 2))).toEqual(['Person 1', 'Person 2', 'Person 3', 'Person 4'])
      expect(names(named(['Juontaja', 'Vieras', 'Vieras 2'], 2))).toEqual(['Person 1', 'Person 2', 'Person 3'])
      // Someone moved to the left keeps their number, and a name the user gave is theirs.
      expect(names(named(['Guest', 'Host', 'Olli'], 2))).toEqual(['Person 2', 'Person 1', 'Olli'])
    })
    it('are left alone once the user has named someone Host in a newer project', () => {
      expect(names(named(['Host', 'Guest'], PROJECT_VERSION))).toEqual(['Host', 'Guest'])
    })
    it('follow the language of the app', () => {
      expect(names(named(['Henkilö 1', 'Henkilö 2'], PROJECT_VERSION))).toEqual(['Person 1', 'Person 2'])
    })
  })

  describe('migrating v1 (speaker1/speaker2) projects', () => {
    it('turns both speakers into a two-speaker list, keeping photos and transforms', () => {
      const migrated = migrateProject(v1Project({ sourceImageUrl: 'guest-photo' }))

      expect(migrated.version).toBe(PROJECT_VERSION)
      expect(migrated.speakers).toHaveLength(2)
      expect(migrated.speakers[0]).toMatchObject({ name: 'Person 1', sourceImageUrl: 'host-photo', cutoutUrl: 'host-cutout' })
      expect(migrated.speakers[0].transform.x).toBe(350)
      expect(migrated.speakers[1]).toMatchObject({ name: 'Person 2', sourceImageUrl: 'guest-photo' })
      expect(migrated.layoutId).toBe(getDefaultLayout(2).id)
      expect('speaker1' in migrated).toBe(false)
    })

    it('keeps the layer order, mapped to the new speaker ids', () => {
      const migrated = migrateProject(v1Project())
      const [host, guest] = migrated.speakers.map((s) => s.id)

      expect(migrated.layerOrder).toEqual(['background', guest, host, 'text'])
    })

    it('treats a hidden, empty speaker2 as the old single-speaker mode', () => {
      const migrated = migrateProject(v1Project({ visible: false }))

      expect(migrated.speakers).toHaveLength(1)
      expect(migrated.layoutId).toBe(getDefaultLayout(1).id)
      expect(migrated.layerOrder).toEqual(['background', migrated.speakers[0].id, 'text'])
    })

    it('keeps a hidden speaker2 that still has a photo', () => {
      const migrated = migrateProject(v1Project({ visible: false, sourceImageUrl: 'guest-photo' }))

      expect(migrated.speakers).toHaveLength(2)
      expect(migrated.speakers[1].visible).toBe(false)
    })

    it('fills in a missing gradient field on old backgrounds', () => {
      expect(migrateProject(v1Project()).background.gradient).toBeNull()
    })

    it('leaves current-version projects untouched', () => {
      const project = createDefaultProject()
      expect(migrateProject(project)).toBe(project)
    })

    it('migrates on load from storage and on JSON import', async () => {
      localStorage.setItem('yt_thumb_proj_proj_old', JSON.stringify(v1Project()))
      localStorage.setItem(
        'yt_thumb_projects_index',
        JSON.stringify([{ id: 'proj_old', name: 'Old Episode', updatedAt: '2026-09-12T10:00:00.000Z' }])
      )
      // A fresh module and database, as on the first launch after upgrading.
      vi.resetModules()
      globalThis.indexedDB = new IDBFactory()
      const fresh = await import('../modules/thumbnail/thumbnailStorage')

      expect((await fresh.loadProjectFromStorage('proj_old'))?.speakers).toHaveLength(2)
      expect((await fresh.listStoredProjects()).map((p) => p.id)).toEqual(['proj_old'])
      expect(localStorage.getItem('yt_thumb_proj_proj_old')).toBeNull()
      expect(localStorage.getItem('yt_thumb_projects_index')).toBeNull()
      // A real file has its pictures in it.
      const file = JSON.stringify(v1Project()).replaceAll('"host-', '"data:image/png;base64,host-')
      expect(importProjectFromJSON(file).speakers).toHaveLength(2)
    })
  })
})
