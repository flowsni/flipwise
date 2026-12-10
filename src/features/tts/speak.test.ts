import { afterEach, describe, expect, it, vi } from 'vitest'
import { rankVoices, speak, stopSpeaking, voiceLabel, voicesFor } from './speak'

const found = vi.hoisted(() => ({ value: null as { rec: object; blob: Blob } | null }))
vi.mock('./recordings', () => ({
  recordingsAvailable: (lang: string) => lang === 'en',
  canLookUp: () => true,
  findRecording: () => Promise.resolve(found.value),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  found.value = null
})

function stubSpeech() {
  const spoken: { text: string; onend?: () => void }[] = []
  vi.stubGlobal('window', { speechSynthesis: {} })
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ name: 'A', voiceURI: 'a', lang: 'en-US' }],
    cancel: () => {},
    speak: (u: { text: string; onend?: () => void }) => spoken.push(u),
  })
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string
      constructor(text: string) {
        this.text = text
      }
    },
  )
  return spoken
}

describe('rankVoices', () => {
  const v = (voiceURI: string, extra: Partial<SpeechSynthesisVoice> = {}) => ({
    voiceURI,
    name: voiceURI,
    lang: 'en-US',
    localService: false,
    default: false,
    ...extra,
  })
  const best = (...args: Parameters<typeof rankVoices>) => rankVoices(...args)[0]?.voiceURI
  it('puts the chosen voice first', () => {
    expect(best([v('Ava (Premium)'), v('Fred')], 'en', 'Fred')).toBe('Fred')
  })
  it('prefers the exact locale, then quality, then on-device, then the default', () => {
    expect(best([v('Ava (Premium)'), v('Dan', { lang: 'en-gb' })], 'en-GB')).toBe('Dan')
    expect(best([v('Fred', { default: true }), v('Ava (Premium)')], 'en')).toBe('Ava (Premium)')
    expect(best([v('Fred', { default: true }), v('Kate', { localService: true })], 'en')).toBe(
      'Kate',
    )
    expect(best([v('Fred'), v('Kate', { default: true })], 'en')).toBe('Kate')
  })
})

describe('speak', () => {
  it('resolves on stopSpeaking and on a new call, though iOS fires no end event', async () => {
    stubSpeech()
    const first = speak('hola', 'es')
    stopSpeaking()
    await first
    const second = speak('hola', 'es')
    speak('adiós', 'es')
    await second
  })

  it('falls back to the system voice when the recording does not play', async () => {
    const spoken = stubSpeech()
    vi.stubGlobal('caches', {})
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} })
    vi.stubGlobal(
      'Audio',
      class {
        play = () => Promise.reject(new Error('NotAllowedError'))
        pause() {}
      },
    )
    found.value = { rec: {}, blob: new Blob() }
    const done = speak('apple', 'en')
    await vi.waitFor(() => expect(spoken.map((u) => u.text)).toContain('apple'))
    spoken.find((u) => u.text === 'apple')?.onend?.()
    await done
  })
})

describe('voicesFor', () => {
  it('drops macOS novelty voices by voiceURI, whatever their localized name', () => {
    const voice = (name: string, voiceURI: string) => ({ name, voiceURI, lang: 'en-US' })
    vi.stubGlobal('window', { speechSynthesis: {} })
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [
        voice('Орган', 'com.apple.speech.synthesis.voice.Organ'),
        voice('Бабушка', 'com.apple.eloquence.en-US.Grandma'),
        voice('Пузырьки', 'Пузырьки'),
        voice('Grandpa (английский (США))', 'Grandpa (английский (США))'),
        voice('Bad News', 'Bad News'),
        voice('Samantha', 'com.apple.voice.compact.en-US.Samantha'),
      ],
    })
    expect(voicesFor('en').map((v) => v.name)).toEqual(['Samantha'])
  })
})

describe('voiceLabel', () => {
  const region = (r: string) => new Intl.DisplayNames(['ru'], { type: 'region' }).of(r)
  it('drops the bracketed tail and adds the region', () => {
    expect(voiceLabel({ name: 'Eddy (английский (Великобритания))', lang: 'en-GB' })).toBe(
      `Eddy · ${region('GB')}`,
    )
  })
  it('keeps the bare name without a region or on a bad tag', () => {
    expect(voiceLabel({ name: 'Eddy (x)', lang: 'en' })).toBe('Eddy')
    expect(voiceLabel({ name: 'Eddy', lang: '' })).toBe('Eddy')
  })
  it('reads the region from script and underscore tags', () => {
    expect(voiceLabel({ name: 'Ting', lang: 'zh-Hans-CN' })).toBe(`Ting · ${region('CN')}`)
    expect(voiceLabel({ name: 'Eddy', lang: 'en_gb' })).toBe(`Eddy · ${region('GB')}`)
  })
})
