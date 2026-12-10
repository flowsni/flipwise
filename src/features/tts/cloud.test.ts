import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setSetting } from '@/lib'
import { cloudAvailable, cloudKey, findCloudVoice, pcmToWav } from './cloud'

function stubCache() {
  const store = new Map<string, Response>()
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (k: string) => store.get(k)?.clone(),
      put: async (k: string, r: Response) => void store.set(k, r),
    }),
  })
  return store
}

beforeEach(() => {
  setSetting('ai.keys', {})
  setSetting('ai.provider', null)
  setSetting('tts.ai', true)
})
afterEach(() => vi.unstubAllGlobals())

describe('cloudKey', () => {
  it('prefers the chosen provider, else OpenAI, else Gemini, and ignores keys that cannot speak', () => {
    setSetting('ai.keys', { anthropic: 'a' })
    expect(cloudKey()).toBeNull()
    setSetting('ai.keys', { gemini: 'g', openai: 'o' })
    expect(cloudKey()).toEqual({ provider: 'openai', key: 'o' })
    setSetting('ai.provider', 'gemini')
    expect(cloudKey()).toEqual({ provider: 'gemini', key: 'g' })
    setSetting('ai.keys', { gemini: 'g' })
    setSetting('ai.provider', 'anthropic')
    expect(cloudKey()).toEqual({ provider: 'gemini', key: 'g' })
  })

  it('is off when the switch is off', () => {
    stubCache()
    setSetting('ai.keys', { openai: 'o' })
    expect(cloudAvailable()).toBe(true)
    setSetting('tts.ai', false)
    expect(cloudAvailable()).toBe(false)
  })
})

describe('pcmToWav', () => {
  it('writes a 44-byte mono 16-bit header', async () => {
    const wav = pcmToWav(new Uint8Array([1, 2, 3, 4]), 24000)
    const v = new DataView(await wav.arrayBuffer())
    expect(wav.size).toBe(48)
    expect(wav.type).toBe('audio/wav')
    expect(v.getUint32(24, true)).toBe(24000)
    expect(v.getUint32(40, true)).toBe(4)
  })
})

describe('findCloudVoice', () => {
  it('asks OpenAI once, then plays from the cache', async () => {
    stubCache()
    setSetting('ai.keys', { openai: 'sk-test' })
    const fetch = vi.fn(async () => new Response(new Blob(['mp3'], { type: 'audio/mpeg' })))
    vi.stubGlobal('fetch', fetch)
    expect(await (await findCloudVoice('Good morning', 'en'))?.text()).toBe('mp3')
    expect(await (await findCloudVoice('Good morning', 'en'))?.text()).toBe('mp3')
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.openai.com/v1/audio/speech')
    expect(JSON.parse(init.body as string)).toMatchObject({ input: 'Good morning' })
  })

  it('wraps Gemini PCM in WAV', async () => {
    stubCache()
    setSetting('ai.keys', { gemini: 'g' })
    const data = btoa('\x01\x02')
    vi.stubGlobal('fetch', async () =>
      Response.json({
        candidates: [
          { content: { parts: [{ inlineData: { data, mimeType: 'audio/L16;rate=16000' } }] } },
        ],
      }),
    )
    const wav = await findCloudVoice('Hallo', 'de')
    expect(wav?.type).toBe('audio/wav')
    expect(new DataView(await wav!.arrayBuffer()).getUint32(24, true)).toBe(16000)
  })

  it('asks once for two taps while the request runs', async () => {
    stubCache()
    setSetting('ai.keys', { openai: 'sk-test' })
    const fetch = vi.fn(async () => new Response(new Blob(['mp3'], { type: 'audio/mpeg' })))
    vi.stubGlobal('fetch', fetch)
    const [a, b] = await Promise.all([findCloudVoice('Hi', 'en'), findCloudVoice('Hi', 'en')])
    expect(a?.size).toBe(3)
    expect(b).toBe(a)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps case apart: US and us are different clips', async () => {
    stubCache()
    setSetting('ai.keys', { openai: 'sk-test' })
    const fetch = vi.fn(async () => new Response(new Blob(['mp3'], { type: 'audio/mpeg' })))
    vi.stubGlobal('fetch', fetch)
    await findCloudVoice('US', 'en')
    await findCloudVoice('us', 'en')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  // A refused key pauses only that key; a corrected one is asked at once.
  it('returns null without caching on an error and stops asking after a refused key', async () => {
    const store = stubCache()
    setSetting('ai.keys', { openai: 'bad' })
    const fetch = vi.fn(async () => new Response('', { status: 401 }))
    vi.stubGlobal('fetch', fetch)
    expect(await findCloudVoice('hi', 'en')).toBeNull()
    expect(await findCloudVoice('bye', 'en')).toBeNull()
    expect(store.size).toBe(0)
    expect(fetch).toHaveBeenCalledTimes(1)
    setSetting('ai.keys', { openai: 'fixed' })
    await findCloudVoice('bye', 'en')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('does nothing without a key', async () => {
    stubCache()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await findCloudVoice('hi', 'en')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })
})
