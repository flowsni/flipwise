import { getSetting } from '@/lib'
import { cloudAvailable, findCloudVoice } from './cloud'
import { canLookUp, findRecording, recordingsAvailable } from './recordings'

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

// macOS novelty voices. Safari's voiceURI ends with the English id; Chrome's voiceURI equals the
// localized name, so the name (before « (») is matched too.
// shortcut: English and Russian names only, other system languages keep these voices; add names on request.
const NOVELTY = new Set([
  ...['Albert', 'BadNews', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Deranged', 'GoodNews'],
  ...['Bad News', 'Good News'],
  ...['Hysterical', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox'],
  ...['Grandma', 'Grandpa'],
  ...['Альберт', 'Бах', 'Виолончель', 'Воббл', 'Зарвокс', 'Колокольчик', 'Орган', 'Прыг-скок'],
  ...['Плохие новости', 'Хорошие новости', 'Пузырьки', 'Суперзвезда', 'Триноид', 'Шепот', 'Шутник'],
])
const isNovelty = (v: SpeechSynthesisVoice) =>
  [v.voiceURI.split('.').pop(), v.name.split(' (')[0]].some((n) => NOVELTY.has(n ?? ''))

export function voicesFor(lang: string): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return []
  const base = lang.toLowerCase()
  return speechSynthesis
    .getVoices()
    .filter((v) => !isNovelty(v))
    .filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === base)
}

/** «Eddy (английский (Великобритания))» + en-GB → «Eddy · Великобритания». */
export function voiceLabel({ name, lang }: { name: string; lang: string }): string {
  const base = name.replace(/\s*\(.*\)\s*$/, '') || name
  try {
    const region = new Intl.Locale(lang.replace('_', '-')).region
    const country = region && new Intl.DisplayNames(['ru'], { type: 'region' }).of(region)
    return country ? `${base} · ${country}` : base
  } catch {
    return base
  }
}

const QUALITY = /natural|premium|enhanced|google/i

/** Best first: the user's choice, the exact locale, a high-quality voice, an on-device one, the default. */
export function rankVoices<
  V extends Pick<SpeechSynthesisVoice, 'voiceURI' | 'name' | 'lang' | 'localService' | 'default'>,
>(voices: V[], lang: string, chosen?: string): V[] {
  const exact = lang.toLowerCase().replace('_', '-')
  const score = (v: V) =>
    (v.voiceURI === chosen ? 16 : 0) +
    (v.lang.toLowerCase().replace('_', '-') === exact ? 8 : 0) +
    (QUALITY.test(v.name) ? 4 : 0) +
    (v.localService ? 2 : 0) +
    (v.default ? 1 : 0)
  return [...voices].sort((a, b) => score(b) - score(a))
}

const pickVoice = (lang: string) =>
  rankVoices(voicesFor(lang), lang, getSetting<Record<string, string>>('tts.voice', {})[lang])[0]

// A tiny silent mp3: playing it inside the tap unlocks the shared <audio> for the play() that
// follows an await (iOS Safari only allows play() during a gesture).
const SILENT =
  'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU2LjM2LjEwMAAAAAAAAAAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAABIADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV6urq6urq6urq6urq6urq6urq6urq6urq6v////////////////////////////////8AAAAATGF2YzU2LjQxAAAAAAAAAAAAAAAAJAAAAAAAAAAAASDs90hvAAAAAAAAAAAAAAAAAAAA//MUZAAAAAGkAAAAAAAAA0gAAAAATEFN//MUZAMAAAGkAAAAAAAAA0gAAAAARTMu//MUZAYAAAGkAAAAAAAAA0gAAAAAOTku//MUZAkAAAGkAAAAAAAAA0gAAAAANVVV'

let audio: HTMLAudioElement | undefined
let objectUrl = ''
let call = 0
let finish: (() => void) | undefined
let speechUnlocked = false
let voicesWaited = false

function settle() {
  const f = finish
  finish = undefined
  f?.()
}

// Resolves the pending promise itself: after cancel() iOS often fires no `end` event.
export function stopSpeaking(): void {
  call++
  audio?.pause()
  if (ttsSupported()) speechSynthesis.cancel()
  settle()
}

function say(text: string, lang: string, id: number, onStart?: () => void) {
  if (id !== call) return
  if (!ttsSupported()) return settle()
  if (!voicesWaited && speechSynthesis.getVoices().length === 0) {
    // Chrome loads voices asynchronously; wait for them once.
    voicesWaited = true
    const go = () => {
      speechSynthesis.removeEventListener('voiceschanged', go)
      clearTimeout(timer)
      say(text, lang, id, onStart)
    }
    const timer = setTimeout(go, 500)
    speechSynthesis.addEventListener('voiceschanged', go)
    return
  }
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  const voice = pickVoice(lang)
  if (voice) u.voice = voice
  u.rate = 0.95
  u.onstart = () => id === call && onStart?.()
  u.onend = u.onerror = () => id === call && settle()
  speechSynthesis.speak(u)
}

function unlock() {
  audio ??= new Audio()
  audio.src = SILENT
  // Changing src below interrupts this play() with an AbortError.
  audio.play().catch(() => {})
  if (!speechUnlocked && ttsSupported()) {
    speechUnlocked = true
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    speechSynthesis.speak(u)
  }
}

function play(blob: Blob, text: string, lang: string, id: number, onStart?: () => void) {
  audio ??= new Audio()
  const a = audio
  let fell = false
  const fallback = () => {
    if (id !== call || fell) return
    fell = true
    say(text, lang, id, onStart)
  }
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = URL.createObjectURL(blob)
  a.src = objectUrl
  a.onplaying = () => id === call && onStart?.()
  a.onended = () => id === call && !fell && settle()
  a.onerror = fallback
  a.play().catch(fallback)
}

/**
 * Plays a voice from the user's AI key when it is on, else a native speaker's recording,
 * else the system voice. Resolves when
 * the sound ends or is stopped; a new call stops the previous one. `onStart` fires when sound begins.
 * Call it synchronously from the tap: the unlock below must run inside the gesture.
 */
export function speak(text: string, lang: string, onStart?: () => void): Promise<void> {
  const clean = text.replace(/\[\[|\]\]/g, '').trim()
  stopSpeaking()
  if (!clean) return Promise.resolve()
  const id = call
  return new Promise<void>((resolve) => {
    finish = resolve
    const recording = recordingsAvailable(lang) && canLookUp(clean)
    const cloud = cloudAvailable()
    // Nothing to fetch: speak inside the tap, as before.
    if (!recording && !cloud) return say(clean, lang, id, onStart)
    unlock()
    // The AI voice, when the user turned it on, comes first. The recording search starts at the
    // same time so a hung AI request doesn't add its own wait on top.
    const rec = recording ? findRecording(clean, lang) : null
    ;(cloud ? findCloudVoice(clean, lang) : Promise.resolve(null))
      .then(async (blob) => (blob || !rec || id !== call ? blob : ((await rec)?.blob ?? null)))
      .then((blob) => {
        if (id !== call) return
        if (blob) play(blob, clean, lang, id, onStart)
        else say(clean, lang, id, onStart)
      })
      .catch(() => say(clean, lang, id, onStart))
  })
}

/** The system voice only, for trying a voice in settings. */
export function speakSystem(text: string, lang: string): Promise<void> {
  stopSpeaking()
  const id = call
  return new Promise<void>((resolve) => {
    finish = resolve
    say(text, lang, id)
  })
}
