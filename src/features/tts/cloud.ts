import type { ProviderId } from '@/features/ai/catalog'
import { getSetting } from '@/lib'

// shortcut: fixed models and voices; make them settings if users ask for another voice.
const OPENAI_MODEL = 'gpt-4o-mini-tts'
const GEMINI_MODEL = 'gemini-2.5-flash-preview-tts'
const CACHE = 'flipwise-tts'
const TIMEOUT = 8000

type CloudProvider = 'openai' | 'gemini'

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`tts ${status}`)
  }
}
// A refused key (Gemini says 400) or a rate limit: stop asking for a while instead of every tap.
const REFUSED = new Set([400, 401, 403, 429])
const PAUSE = 10 * 60 * 1000
let pausedUntil = 0
let pausedKey = ''
const inFlight = new Map<string, Promise<Blob | null>>()

/** The key used for speech: the chosen AI provider's if it can speak, else any stored OpenAI or Gemini key. */
export function cloudKey(): { provider: CloudProvider; key: string } | null {
  const keys = getSetting<Partial<Record<ProviderId, string>>>('ai.keys', {})
  const order: CloudProvider[] =
    getSetting<ProviderId | null>('ai.provider', null) === 'gemini'
      ? ['gemini', 'openai']
      : ['openai', 'gemini']
  const provider = order.find((p) => keys[p])
  return provider ? { provider, key: keys[provider]! } : null
}

export function cloudAvailable(): boolean {
  return typeof caches !== 'undefined' && getSetting('tts.ai', false) && !!cloudKey()
}

const englishName = (lang: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(lang) ?? lang
  } catch {
    return lang
  }
}

/** Gemini answers raw 16-bit mono PCM; a WAV header makes it playable by <audio>. */
export function pcmToWav(pcm: Uint8Array<ArrayBuffer>, rate: number): Blob {
  const h = new DataView(new ArrayBuffer(44))
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) h.setUint8(at + i, s.charCodeAt(i))
  }
  ascii(0, 'RIFF')
  h.setUint32(4, 36 + pcm.length, true)
  ascii(8, 'WAVEfmt ')
  h.setUint32(16, 16, true)
  h.setUint16(20, 1, true)
  h.setUint16(22, 1, true)
  h.setUint32(24, rate, true)
  h.setUint32(28, rate * 2, true)
  h.setUint16(32, 2, true)
  h.setUint16(34, 16, true)
  ascii(36, 'data')
  h.setUint32(40, pcm.length, true)
  return new Blob([h.buffer, pcm], { type: 'audio/wav' })
}

async function openai(text: string, lang: string, key: string, signal: AbortSignal) {
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    signal,
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      voice: 'coral',
      input: text,
      instructions: `You are a native ${englishName(lang)} speaker. Read clearly at a natural, slightly slow pace for a language learner.`,
      response_format: 'mp3',
    }),
  })
  if (!res.ok) throw new HttpError(res.status)
  return res.blob()
}

async function gemini(text: string, lang: string, key: string, signal: AbortSignal) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      signal,
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: `Read clearly, as a native ${englishName(lang)} speaker:\n${text}` }],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
        },
      }),
    },
  )
  if (!res.ok) throw new HttpError(res.status)
  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[]
  }
  const data = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData
  if (!data?.data) throw new Error('gemini: no audio')
  const rate = Number(/rate=(\d+)/.exec(data.mimeType ?? '')?.[1] ?? 24000)
  return pcmToWav(
    Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0)),
    rate,
  )
}

const keyOf = (text: string, lang: string) =>
  `/tts-ai/${lang}/${encodeURIComponent(text.normalize('NFC'))}`

/**
 * Cache first, then the user's OpenAI or Gemini key. Any failure (no key, offline, timeout,
 * a refused key) returns null so the caller falls back to the system voice. A second tap while
 * the first request runs waits for it instead of paying twice.
 */
export function findCloudVoice(text: string, lang: string): Promise<Blob | null> {
  const key = keyOf(text, lang)
  let pending = inFlight.get(key)
  if (!pending) {
    pending = lookUp(text, lang, key).finally(() => inFlight.delete(key))
    inFlight.set(key, pending)
  }
  return pending
}

// shortcut: clips are never evicted; add an LRU cap if storage complaints appear.
async function lookUp(text: string, lang: string, key: string): Promise<Blob | null> {
  const auth = cloudKey()
  if (typeof caches === 'undefined' || !auth || !getSetting('tts.ai', false)) return null
  try {
    const cache = await caches.open(CACHE)
    const hit = await cache.match(key)
    if (hit) return await hit.blob()
    if (!navigator.onLine || (auth.key === pausedKey && Date.now() < pausedUntil)) return null
    const signal = AbortSignal.timeout(TIMEOUT)
    const blob = await (auth.provider === 'openai' ? openai : gemini)(text, lang, auth.key, signal)
    if (!blob.size) return null
    await cache.put(key, new Response(blob, { headers: { 'content-type': blob.type } }))
    return blob
  } catch (e) {
    if (e instanceof HttpError && REFUSED.has(e.status)) {
      pausedKey = auth.key
      pausedUntil = Date.now() + PAUSE
    }
    return null
  }
}
