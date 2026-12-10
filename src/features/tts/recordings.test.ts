import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  allowedLicense,
  buildQuery,
  canLookUp,
  findRecording,
  pickRecording,
  speakerOf,
  termOfFile,
} from './recordings'

const page = (
  title: string,
  index: number | undefined,
  license = 'CC BY-SA 4.0',
  artist = '<ul><li>Speaker: <a href="u">Vealhurl</a></li><li>Recorder: Bot</li></ul>',
) => ({
  title,
  index,
  videoinfo: [
    {
      descriptionurl: `https://commons.wikimedia.org/wiki/${title}`,
      derivatives: [
        { src: `${title}.ogg`, type: 'audio/ogg; codecs="vorbis"' },
        { src: `${title}.mp3`, type: 'audio/mpeg' },
      ],
      extmetadata: {
        LicenseShortName: { value: license },
        LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
        Artist: { value: artist },
      },
    },
  ],
})
const answer = (...pages: ReturnType<typeof page>[]) => ({
  query: { pages: Object.fromEntries(pages.map((p, i) => [String(i + 1), p])) },
})

describe('termOfFile', () => {
  it('reads Lingua Libre and en-us titles', () => {
    expect(termOfFile('File:LL-Q1860 (eng)-Vealhurl-go through.wav')).toEqual({
      qid: 'Q1860',
      term: 'go through',
    })
    expect(termOfFile('File:En-us-apple.ogg')).toEqual({ term: 'apple', enUs: true })
    expect(termOfFile('File:Apple.jpg')).toBeNull()
  })
})

describe('pickRecording', () => {
  it('matches the term exactly', () => {
    const json = answer(
      page('File:LL-Q1860 (eng)-Vealhurl-go through.wav', 1),
      page('File:LL-Q1860 (eng)-Vealhurl-Go.wav', 2),
    )
    expect(pickRecording(json, 'go', 'en')?.src).toBe('File:LL-Q1860 (eng)-Vealhurl-Go.wav.mp3')
    expect(
      pickRecording(
        answer(page('File:LL-Q1860 (eng)-Flame, not lame-chess-apple.wav', 1)),
        'apple',
        'en',
      ),
    ).toBeNull()
  })

  it('drops a file whose user name has a hyphen, and a file of another language', () => {
    expect(
      pickRecording(answer(page('File:LL-Q1860 (eng)-Jean-Luc-apple.wav', 1)), 'apple', 'en'),
    ).toBeNull()
    expect(
      pickRecording(answer(page('File:LL-Q150 (fra)-X-apple.wav', 1)), 'apple', 'en'),
    ).toBeNull()
  })

  it('matches a multi-word term and ignores [[ ]] and case', () => {
    const json = answer(page('File:LL-Q188 (deu)-X-guten Tag.wav', 1))
    expect(pickRecording(json, '[[Guten]] tag', 'de')).not.toBeNull()
  })

  it('ranks en-us first, then CC0, then search order', () => {
    const ll = page('File:LL-Q1860 (eng)-A-apple.wav', 2)
    const cc0 = page('File:LL-Q1860 (eng)-B-apple.wav', 3, 'CC0')
    const first = page('File:LL-Q1860 (eng)-C-apple.wav', 1)
    const enUs = page('File:En-us-apple.ogg', undefined, 'CC BY 3.0')
    expect(pickRecording(answer(ll, cc0, first, enUs), 'apple', 'en')?.src).toBe(
      'File:En-us-apple.ogg.mp3',
    )
    expect(pickRecording(answer(ll, cc0, first), 'apple', 'en')?.src).toBe(
      'File:LL-Q1860 (eng)-B-apple.wav.mp3',
    )
    expect(pickRecording(answer(ll, first), 'apple', 'en')?.src).toBe(
      'File:LL-Q1860 (eng)-C-apple.wav.mp3',
    )
  })

  it('skips non-free licenses and CC BY files without an author', () => {
    expect(
      pickRecording(
        answer(page('File:LL-Q1860 (eng)-A-apple.wav', 1, 'CC BY-NC 4.0')),
        'apple',
        'en',
      ),
    ).toBeNull()
    expect(
      pickRecording(
        answer(page('File:LL-Q1860 (eng)-A-apple.wav', 1, 'Some license')),
        'apple',
        'en',
      ),
    ).toBeNull()
    const anonymous = (license: string) =>
      pickRecording(answer(page('File:LL-Q1860 (eng)-A-apple.wav', 1, license, '')), 'apple', 'en')
    expect(anonymous('CC BY-SA 4.0')).toBeNull()
    expect(anonymous('CC0')).not.toBeNull()
  })

  it('drops metadata links that are not https', () => {
    const p = page('File:LL-Q1860 (eng)-A-apple.wav', 1)
    p.videoinfo[0]!.descriptionurl = 'javascript:alert(1)'
    expect(pickRecording(answer(p), 'apple', 'en')?.page).toBe('')
  })

  it('returns the mp3 derivative with its credits', () => {
    expect(
      pickRecording(answer(page('File:LL-Q1860 (eng)-A-apple.wav', 1)), 'apple', 'en'),
    ).toEqual({
      src: 'File:LL-Q1860 (eng)-A-apple.wav.mp3',
      speaker: 'Vealhurl',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      page: 'https://commons.wikimedia.org/wiki/File:LL-Q1860 (eng)-A-apple.wav',
    })
  })
})

describe('allowedLicense', () => {
  it('takes free licenses only', () => {
    for (const l of ['CC0', 'Public domain', 'CC BY 3.0', 'CC BY-SA 4.0', 'CC BY-SA 3.0 de'])
      expect(allowedLicense(l), l).toBe(true)
    for (const l of ['CC BY-NC 4.0', 'CC BY-ND 4.0', 'CC BY-NC-SA 3.0', 'GFDL', ''])
      expect(allowedLicense(l), l).toBe(false)
  })
})

describe('canLookUp', () => {
  it('takes one to three words without title-breaking characters', () => {
    expect(canLookUp('apple')).toBe(true)
    expect(canLookUp(' go  through it ')).toBe(true)
    expect(canLookUp('one two three four')).toBe(false)
    expect(canLookUp('[[apple]]')).toBe(true)
    expect(canLookUp('a#b')).toBe(false)
    expect(canLookUp('a|b')).toBe(false)
    expect(canLookUp('  ')).toBe(false)
  })
})

describe('buildQuery', () => {
  it('strips quotes and backslashes', () => {
    expect(buildQuery('say "hi"\\', 'Q1860')).toBe('intitle:"say hi" intitle:"LL-Q1860"')
  })
})

describe('speakerOf', () => {
  it('credits the speaker', () => {
    expect(speakerOf('Speaker: X / Recorder: Y')).toBe('X')
    expect(
      speakerOf('<ul><li>Speaker: <a href="a">Jo &amp; Co</a></li><li>Recorder: Y</li></ul>'),
    ).toBe('Jo & Co')
    expect(speakerOf('<a href="a">Someone</a>')).toBe('Someone')
  })
})

describe('findRecording', () => {
  afterEach(() => vi.unstubAllGlobals())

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

  it('does not remember «none» after a network error, but does after an empty answer', async () => {
    const store = stubCache()
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')))
    expect(await findRecording('apple', 'de')).toBeNull()
    expect(store.size).toBe(0)

    const fetchMock = vi.fn(async () => Response.json({ query: { pages: {} } }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await findRecording('apple', 'de')).toBeNull()
    expect([...store.keys()]).toEqual(['/tts/de/apple'])
    expect(await findRecording('Apple', 'de')).toBeNull()
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('caches a found recording and plays it again without the network', async () => {
    stubCache()
    const json = answer(page('File:LL-Q188 (deu)-A-apple.wav', 1))
    vi.stubGlobal('fetch', async (url: string) =>
      url.endsWith('.mp3') ? new Response('mp3') : Response.json(json),
    )
    expect((await findRecording('apple', 'de'))?.rec.speaker).toBe('Vealhurl')
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')))
    expect(await (await findRecording('apple', 'de'))?.blob.text()).toBe('mp3')
  })

  it('stops waiting after 2.5 s but caches a late answer for the next tap', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    stubCache()
    let answerNow = () => {}
    const late = new Promise<void>((r) => {
      answerNow = r
    })
    const json = answer(page('File:LL-Q188 (deu)-A-apple.wav', 1))
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('.mp3')) return new Response('mp3')
      await late
      return Response.json(json)
    })
    vi.stubGlobal('fetch', fetchMock)
    const first = findRecording('apple', 'de')
    await vi.advanceTimersByTimeAsync(2500)
    expect(await first).toBeNull()
    // A second tap while the search runs joins it instead of asking again.
    const second = findRecording('apple', 'de')
    answerNow()
    expect((await second)?.rec.speaker).toBe('Vealhurl')
    expect(fetchMock.mock.calls.filter(([u]) => !u.endsWith('.mp3'))).toHaveLength(1)
    vi.useRealTimers()
  })
})
