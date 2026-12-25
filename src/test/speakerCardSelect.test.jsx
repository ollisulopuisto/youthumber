// The lower speaker cards drive the same selection as the Layers panel, and hold the
// mask refinement controls: clicking a card selects its layer for moving and adjusting.
import { createRoot } from 'react-dom/client'
import { act, createElement as h } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import SpeakerSlotsPanel from '../components/ThumbnailEditor/SpeakerSlotsPanel'
import { createDefaultProject } from '../modules/thumbnail/thumbnailState'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container, root
afterEach(() => {
  if (root) act(() => root.unmount())
  root = null
  container?.remove()
  container = null
})

function projectWith(first = {}) {
  const project = createDefaultProject('Test', 2)
  project.speakers[0] = {
    ...project.speakers[0],
    sourceImageUrl: 'data:image/png;base64,AAAA',
    maskUrl: 'data:image/png;base64,BBBB',
    cutoutUrl: 'data:image/png;base64,CCCC',
    ...first,
  }
  return project
}

function renderPanel(project, extra = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  const props = {
    project,
    selectedLayer: null,
    onSelectSpeaker: vi.fn(),
    onEditMask: vi.fn(),
    onToggleManualMask: vi.fn(),
    onUploadSpeakerSource: () => {},
    onTriggerRemoveBackground: () => {},
    onAutoFrameSpeaker: () => {},
    onRemoveSpeaker: () => {},
    onRenameSpeaker: () => {},
    onMoveSpeaker: () => {},
    onUploadBackgroundImage: () => {},
    onClearBackgroundImage: () => {},
    onOpenVideoScan: () => {},
    ...extra,
  }
  act(() => root.render(h(SpeakerSlotsPanel, props)))
  return props
}

it('says the size a background has to fill, also in a portrait project', () => {
  const project = projectWith()
  renderPanel({ ...project, canvas: { width: 720, height: 1280 } })
  expect(container.textContent).toContain('720×1280')
  expect(container.textContent).not.toContain('1280×720')
})

const card = (id) => container.querySelector(`[data-speaker-id="${id}"]`)
const click = (el) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const buttonByText = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === text)

describe('speaker cards select their layer', () => {
  it('clicking a card selects that speaker', () => {
    const project = projectWith()
    const props = renderPanel(project)
    click(card(project.speakers[1].id))
    expect(props.onSelectSpeaker).toHaveBeenCalledWith(project.speakers[1].id)
  })

  it('clicking a button inside a card selects it as well', () => {
    const project = projectWith()
    const props = renderPanel(project)
    click(buttonByText('Auto-frame'))
    expect(props.onSelectSpeaker).toHaveBeenCalledWith(project.speakers[0].id)
  })

  it('marks the card of the selected layer', () => {
    const project = projectWith()
    renderPanel(project, { selectedLayer: project.speakers[1].id })
    expect(card(project.speakers[1].id).getAttribute('aria-current')).toBe('true')
    expect(card(project.speakers[0].id).getAttribute('aria-current')).toBeNull()
  })
})

describe('mask refinement lives in the card', () => {
  it('opens the brush for that speaker', () => {
    const project = projectWith()
    const props = renderPanel(project)
    click(buttonByText('Edit mask by hand…'))
    expect(props.onEditMask).toHaveBeenCalledWith(project.speakers[0].id)
  })

  it('calls it a hand-painted mask once there is one', () => {
    const project = projectWith({ manualMaskUrl: 'data:image/png;base64,DDDD' })
    renderPanel(project)
    expect(buttonByText('Edit hand-painted mask…')).toBeTruthy()
  })

  it('offers the hand-edit switch only when there are hand edits', () => {
    renderPanel(projectWith())
    expect(container.querySelector('input[type="checkbox"]')).toBeNull()
  })

  it('toggles the hand edits for that speaker', () => {
    const project = projectWith({ manualMaskUrl: 'data:image/png;base64,DDDD' })
    const props = renderPanel(project)
    click(container.querySelector('input[type="checkbox"]'))
    expect(props.onToggleManualMask).toHaveBeenCalledWith(project.speakers[0].id, false)
  })

  it('has no mask button before there is a mask', () => {
    renderPanel(projectWith({ maskUrl: undefined }))
    expect(buttonByText('Edit mask by hand…')).toBeUndefined()
  })
})
