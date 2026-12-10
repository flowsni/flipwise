import { type ReactNode, useRef, useState } from 'react'
import { cx } from '@/design'
import { recordingsAvailable } from '@/features/tts/recordings'
import { speak, stopSpeaking, ttsSupported } from '@/features/tts/speak'
import { t } from '@/i18n/ru'
import { useSetting } from '@/lib'

/**
 * The term of a deck-page row: a tap speaks it, a second tap stops. Not a <button>: its text must
 * stay selectable, and a selection blocks the tap. The press shows after 80 ms, like an iOS cell,
 * and no `active:` style or `whileTap` is used: either would flash when a scroll starts on the row.
 */
export function SpeakableTerm({
  term,
  lang,
  children,
}: {
  term: string
  lang: string
  children: ReactNode
}) {
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle')
  const [pressed, setPressed] = useState(false)
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const [recordings] = useSetting('tts.recordings', true)
  // Takes the row's vertical padding so the tap target is 44 px tall without making the row taller.
  const zone = '-ml-4 block pt-3 pb-2 pl-4 text-start font-semibold wrap-anywhere sm:py-3'

  if (!ttsSupported() && !(recordings && recordingsAvailable(lang)))
    return (
      <span className={zone} lang={lang} dir="auto">
        {children}
      </span>
    )

  const release = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
    setPressed(false)
  }
  const toggle = () => {
    if (state !== 'idle') return stopSpeaking()
    setState('loading')
    speak(term, lang, () => setState('playing')).then(() => setState('idle'))
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a <button> can't have its text selected
    <span
      role="button"
      tabIndex={0}
      aria-label={t.deck.speak(term.replace(/\[\[|\]\]/g, ''))}
      lang={lang}
      dir="auto"
      onPointerDown={(e) => {
        release()
        press.current = {
          x: e.clientX,
          y: e.clientY,
          timer: window.setTimeout(() => setPressed(true), 80),
        }
      }}
      onPointerMove={(e) => {
        const p = press.current
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) release()
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onClick={() => {
        if (!window.getSelection()?.toString()) toggle()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          toggle()
        }
      }}
      data-state={state}
      className={cx(
        zone,
        'cursor-pointer rounded-l-2xl select-text transition-colors duration-200',
        pressed || state !== 'idle' ? 'text-primary' : 'text-ink hover:text-primary',
        state === 'loading' && 'motion-safe:animate-pulse',
      )}
    >
      {children}
    </span>
  )
}
