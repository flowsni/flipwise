import { useEffect, useState } from 'react'
import { type CachedRecording, listRecordings } from '@/features/tts/recordings'
import { t } from '@/i18n/ru'

const link = 'font-medium text-primary underline-offset-2 hover:underline'

function Ext({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={link}>
      {children}
    </a>
  )
}

/** CC BY / BY-SA need the speaker credited while their recording plays, so the list stays even with recordings off. */
export function RecordingCredits() {
  const [list, setList] = useState<CachedRecording[]>([])
  useEffect(() => {
    listRecordings().then(setList, () => {})
  }, [])

  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">
        {t.settings.recordingsAuthors(list.length)}
      </summary>
      <ul className="flex flex-col gap-3 pt-2">
        {list.length === 0 && <li className="text-ink-2">{t.settings.recordingsEmpty}</li>}
        {list.map(({ term, lang, rec }) => (
          <li key={`${lang}/${term}`}>
            <span className="font-semibold" lang={lang} dir="auto">
              {term}
            </span>
            <span className="block text-ink-2">
              {rec.speaker && `${t.settings.recordingAuthor(rec.speaker)} `}
              {rec.licenseUrl ? (
                <Ext href={rec.licenseUrl}>{`${t.settings.recordingLicense} ${rec.license} ↗`}</Ext>
              ) : (
                `${t.settings.recordingLicense} ${rec.license}`
              )}
              {'. '}
              {rec.page && <Ext href={rec.page}>{`${t.settings.recordingFile} ↗`}</Ext>}
            </span>
          </li>
        ))}
        <li className="text-ink-2">
          {t.settings.recordingsSource(
            <Ext key="ll" href="https://lingualibre.org">
              Lingua Libre
            </Ext>,
            <Ext key="wc" href="https://commons.wikimedia.org">
              Wikimedia Commons
            </Ext>,
          )}
        </li>
      </ul>
    </details>
  )
}
