import { afterEach, describe, expect, it, vi } from 'vitest'
import { voiceLabel, voicesFor } from './speak'

afterEach(() => vi.unstubAllGlobals())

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
