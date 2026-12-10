import { getSetting } from '@/lib'

export interface Recording {
  src: string
  speaker: string
  license: string
  licenseUrl: string
  page: string
}

export interface CachedRecording {
  term: string
  lang: string
  rec: Recording
  at: number
}

/** Lingua Libre language items; a language missing here is never looked up. */
export const QID: Record<string, string> = {
  en: 'Q1860',
  de: 'Q188',
  fr: 'Q150',
  es: 'Q1321',
  it: 'Q652',
  ru: 'Q7737',
  pt: 'Q5146',
  nl: 'Q7411',
  pl: 'Q809',
  uk: 'Q8798',
}

const API = 'https://commons.wikimedia.org/w/api.php'
const PARAMS =
  'prop=videoinfo&viprop=url|derivatives|extmetadata&viextmetadatafilter=LicenseShortName|LicenseUrl|Artist&format=json&origin=*'
const CACHE = 'flipwise-tts'
const NONE_TTL = 30 * 24 * 3600 * 1000
// How long a tap waits for Commons. A slower answer is not thrown away: it lands in the cache
// for the next tap (a cold connection on mobile easily takes longer than the warm 0.3–0.7 s).
const WAIT = 2500
const BACKGROUND = 15000

const clean = (term: string) =>
  term
    .replace(/\[\[|\]\]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
const norm = (s: string) => s.normalize('NFC').toLowerCase()

export function canLookUp(term: string): boolean {
  const s = clean(term)
  return !!s && !/[#<>[\]|{}]/.test(s) && s.split(' ').length <= 3
}

export function buildQuery(term: string, qid: string): string {
  return `intitle:"${clean(term).replace(/["\\]/g, '')}" intitle:"LL-${qid}"`
}

/** `LL-Q1860 (eng)-User-term.wav` or `En-us-term.ogg` → its term; null for anything else. */
export function termOfFile(title: string): { term: string; qid?: string; enUs?: true } | null {
  const ll = /^File:LL-(Q\d+) \([^)]*\)-[^-]+-(.+)\.wav$/i.exec(title)
  if (ll) return { qid: ll[1]!, term: ll[2]! }
  const en = /^File:En-us-(.+)\.ogg$/i.exec(title)
  return en ? { term: en[1]!, enUs: true } : null
}

export function allowedLicense(short: string): boolean {
  return /^(cc0( 1\.0)?|public domain|cc by(-sa)?( \d\.\d)?( [a-z]{2,3})?)$/i.test(short.trim())
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')

/** Commons `Artist` is HTML such as `<li>Speaker: X</li><li>Recorder: Y</li>`; we credit the speaker. */
export function speakerOf(artistHtml: string): string {
  const text = decode(artistHtml.replace(/<\/?(li|br|p|div)[^>]*>/gi, '\n').replace(/<[^>]*>/g, ''))
  const m = /speaker:\s*([^\n/]+)/i.exec(text)
  return (m?.[1] ?? text).replace(/\s+/g, ' ').trim()
}

interface Page {
  title?: string
  index?: number
  videoinfo?: {
    descriptionurl?: string
    derivatives?: { src: string; type: string }[]
    extmetadata?: Record<string, { value?: string } | undefined>
  }[]
}

// Commons metadata ends up in an href.
const https = (url = '') => (/^(https:)?\/\//.test(url) ? url : '')

export function pickRecording(apiJson: unknown, term: string, lang: string): Recording | null {
  const pages = Object.values(
    (apiJson as { query?: { pages?: Record<string, Page> } })?.query?.pages ?? {},
  )
  const want = norm(clean(term))
  const found = pages.flatMap((p) => {
    const file = p.title ? termOfFile(p.title) : null
    const info = p.videoinfo?.[0]
    if (!file || !info || norm(file.term) !== want) return []
    if (file.enUs ? lang !== 'en' : file.qid !== QID[lang]) return []
    const meta = info.extmetadata ?? {}
    const license = meta.LicenseShortName?.value ?? ''
    const speaker = speakerOf(meta.Artist?.value ?? '')
    const mp3 = info.derivatives?.find((d) => d.type.startsWith('audio/mpeg'))
    // CC BY and BY-SA require crediting the speaker; CC0 and PD don't.
    if (!allowedLicense(license) || !mp3 || (!speaker && /^cc by/i.test(license))) return []
    const rec: Recording = {
      src: mp3.src,
      speaker,
      license,
      licenseUrl: https(meta.LicenseUrl?.value),
      page: https(info.descriptionurl),
    }
    return [{ rec, rank: [file.enUs ? 0 : 1, /^cc0/i.test(license) ? 0 : 1, p.index ?? 0] }]
  })
  found.sort(
    (a, b) => a.rank[0]! - b.rank[0]! || a.rank[1]! - b.rank[1]! || a.rank[2]! - b.rank[2]!,
  )
  return found[0]?.rec ?? null
}

async function lookUp(term: string, lang: string): Promise<Recording | null> {
  const signal = AbortSignal.timeout(BACKGROUND)
  type Answer = { query?: { pages?: Record<string, Page> } }
  const get = (q: string) =>
    fetch(`${API}?${q}&${PARAMS}`, { signal }).then((r) =>
      r.ok ? (r.json() as Promise<Answer>) : Promise.reject(),
    )
  const s = encodeURIComponent(buildQuery(term, QID[lang]!))
  const answers = await Promise.all([
    get(`action=query&generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch=${s}`),
    // Commons search has no working OR, so the en-us file is asked for by its exact title.
    lang === 'en'
      ? get(`action=query&titles=${encodeURIComponent(`File:En-us-${clean(term)}.ogg`)}`)
      : ({} as Answer),
  ])
  const pages = Object.assign({}, ...answers.map((a) => a.query?.pages ?? {}))
  return pickRecording({ query: { pages } }, term, lang)
}

const indexKey = (term: string, lang: string) =>
  `/tts/${lang}/${encodeURIComponent(norm(clean(term)))}`
const audioKey = (term: string, lang: string) => `/tts-audio${indexKey(term, lang).slice(4)}`
// The entry lives in the body: header values must be ByteStrings, terms are not.
const entry = (e: { term: string; lang: string; rec: Recording | null; at: number }) =>
  new Response(JSON.stringify(e), { headers: { 'content-type': 'application/json' } })

export function recordingsAvailable(lang: string): boolean {
  return typeof caches !== 'undefined' && lang in QID
}

type Found = { rec: Recording; blob: Blob }
const inFlight = new Map<string, Promise<Found | null>>()

/**
 * Cache first, then Commons. A network error or timeout returns null without remembering
 * «none»: only a successful answer with no fitting file is remembered (for 30 days).
 */
export async function findRecording(term: string, lang: string): Promise<Found | null> {
  if (!recordingsAvailable(lang)) return null
  try {
    const cache = await caches.open(CACHE)
    const hit = await cache.match(indexKey(term, lang))
    if (hit) {
      const e = (await hit.json()) as { rec: Recording | null; at: number }
      const audio = e.rec && (await cache.match(audioKey(term, lang)))
      if (e.rec && audio) return { rec: e.rec, blob: await audio.blob() }
      if (!e.rec && Date.now() - e.at < NONE_TTL) return null
    }
    if (!getSetting('tts.recordings', true) || !navigator.onLine || !canLookUp(term)) return null
    const key = indexKey(term, lang)
    let pending = inFlight.get(key)
    if (!pending) {
      pending = download(cache, term, lang).finally(() => inFlight.delete(key))
      inFlight.set(key, pending)
    }
    return await Promise.race([pending, new Promise<null>((r) => setTimeout(r, WAIT, null))])
  } catch {
    return null
  }
}

async function download(cache: Cache, term: string, lang: string): Promise<Found | null> {
  try {
    const rec = await lookUp(term, lang)
    const at = Date.now()
    if (!rec) {
      await cache.put(indexKey(term, lang), entry({ term: clean(term), lang, rec: null, at }))
      return null
    }
    // Played from a blob, not `audio.src = rec.src`: the service worker doesn't serve upload.wikimedia.org.
    const res = await fetch(rec.src, { signal: AbortSignal.timeout(BACKGROUND) })
    if (!res.ok) return null
    const blob = await res.blob()
    await cache.put(
      audioKey(term, lang),
      new Response(blob, { headers: { 'content-type': 'audio/mpeg' } }),
    )
    await cache.put(indexKey(term, lang), entry({ term: clean(term), lang, rec, at }))
    return { rec, blob }
  } catch {
    return null
  }
}

export async function listRecordings(): Promise<CachedRecording[]> {
  if (typeof caches === 'undefined') return []
  const cache = await caches.open(CACHE)
  const keys = (await cache.keys()).filter((k) => new URL(k.url).pathname.startsWith('/tts/'))
  const all = await Promise.all(keys.map((k) => cache.match(k).then((r) => r?.json())))
  return (all as (CachedRecording | { rec: null })[])
    .filter((e): e is CachedRecording => !!e?.rec)
    .sort((a, b) => b.at - a.at)
}
