// Autosave writes the newest project once the edits pause, and nothing after the editor is gone.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAutosaveProject } from '../hooks/useAutosaveProject'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, save, newest
const getProject = () => newest

function Editor({ project }) {
  useAutosaveProject(project, getProject, save)
  return null
}
const edit = (project) => {
  newest = project
  act(() => root.render(h(Editor, { project })))
}

beforeEach(() => {
  vi.useFakeTimers()
  save = vi.fn().mockResolvedValue(undefined)
  root = createRoot(document.createElement('div'))
})
afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('saves once, 600 ms after the last of several edits', () => {
  edit('a')
  vi.advanceTimersByTime(500)
  edit('b')
  vi.advanceTimersByTime(599)
  expect(save).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(save.mock.calls).toEqual([['b']])
})

it('saves what is newest when the timer fires, not what was drawn', () => {
  edit('a')
  newest = 'newer'
  vi.advanceTimersByTime(600)
  expect(save.mock.calls).toEqual([['newer']])
})

it('waits for an idle moment where the browser has one, and gives it up with the editor', () => {
  let idle
  vi.stubGlobal('requestIdleCallback', vi.fn((run) => { idle = run; return 7 }))
  const cancel = vi.fn()
  vi.stubGlobal('cancelIdleCallback', cancel)
  edit('a')
  vi.advanceTimersByTime(600)
  expect(save).not.toHaveBeenCalled()
  idle()
  expect(save.mock.calls).toEqual([['a']])
  act(() => root.unmount())
  expect(cancel).toHaveBeenCalledWith(7)
  root = createRoot(document.createElement('div'))
})

it('saves nothing after the editor is gone', () => {
  edit('a')
  act(() => root.unmount())
  vi.advanceTimersByTime(5000)
  expect(save).not.toHaveBeenCalled()
  root = createRoot(document.createElement('div'))
})
