// Where the page looks for the engine, and what it says when the engine refuses.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseErrorResponse, resolveBaseUrl } from '../services/backend'
import { listTextures, renderTexture } from '../services/textures'
import { fetchMattingModel, startMattingDownload } from '../services/mattingModel'
import { grabFullResolutionFrame } from '../services/videoScan'

afterEach(() => vi.unstubAllGlobals())
const at = (origin: string) => vi.stubGlobal('location', { origin })
const refuse = (body: string, status = 500) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })))

describe('resolveBaseUrl', () => {
  it('is the page’s own address in the app, whatever its port', () => {
    at('http://127.0.0.1:51234')
    expect(resolveBaseUrl()).toBe('http://127.0.0.1:51234')
  })
  it('is port 5055 when the page comes from the dev server or a file', () => {
    for (const origin of ['http://localhost:5173', 'file://', 'null']) {
      at(origin)
      expect(resolveBaseUrl(), origin).toBe('http://127.0.0.1:5055')
    }
  })
})

describe('an error from the engine', () => {
  it('is its detail, or its whole text when it has none', async () => {
    expect(await parseErrorResponse(new Response('{"detail":"No such file"}'))).toBe('No such file')
    expect(await parseErrorResponse(new Response('{"other":1}'))).toBe('{"other":1}')
    expect(await parseErrorResponse(new Response('Bad gateway'))).toBe('Bad gateway')
  })
  it('reaches the user from every request that must answer', async () => {
    refuse('{"detail":"Disk is full"}')
    await expect(startMattingDownload()).rejects.toThrow(/Disk is full/)
    await expect(renderTexture({ preset: 'smoke', colors: [], seed: 1, width: 1, height: 1 })).rejects.toThrow('Disk is full')
    await expect(grabFullResolutionFrame('/v.mp4', 1)).rejects.toThrow(/Disk is full/)
  })
  it('only hides what is optional', async () => {
    refuse('{"status":"ready","textures":[1],"available":true}', 503)
    expect(await fetchMattingModel()).toBeNull()
    expect(await listTextures()).toEqual({ textures: [], available: false })
  })
})
