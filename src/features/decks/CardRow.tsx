import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Card, Deck } from '@/db'
import { cx, IconSparkles } from '@/design'
import { t } from '@/i18n/ru'
import { hasExamples, highlightRange } from '@/lib'
import { SpeakableTerm } from './SpeakableTerm'

/** The block that holds a list of `CardRow`s; its corners must match the first/last row's. */
export const cardListClass = 'flex flex-col rounded-2xl border border-line bg-surface'

export function Highlight({ text, query }: { text: string; query?: string }) {
  const range = query ? highlightRange(text, query) : null
  if (!range) return text
  const [start, end] = range
  return (
    <>
      {text.slice(0, start)}
      {/* No side padding: it would split the word around a partial match. */}
      <mark className="px-0">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  )
}

/**
 * One card in a list: term and definition, plus whatever actions the screen needs
 * (the deck page speaks the term on tap and adds actions; search and «Трудные слова» link to the
 * card instead). The rows of a list are separated by dividers inside one rounded block, which the
 * parent `<ul>` draws.
 */
export function CardRow({
  card,
  deck,
  to,
  speakLang,
  highlighted,
  highlight,
  meta,
  children,
}: {
  card: Card
  deck: Deck
  to?: string
  /** Deck page: the term speaks on tap in this language. */
  speakLang?: string
  highlighted?: boolean
  /** Search query to mark in the term and definition. */
  highlight?: string
  meta?: ReactNode
  children?: ReactNode
}) {
  const has = hasExamples(card)
  const term = (
    <>
      <Highlight text={card.term} query={highlight} />
      {/* On the deck page the ✨ button shows this instead. */}
      {has && !speakLang && (
        <IconSparkles
          size={14}
          role="img"
          aria-hidden={false}
          aria-label={t.examples.has}
          fill="currentColor"
          className="ms-1.5 inline-block align-[-1px] text-primary"
        />
      )}
    </>
  )
  const text = (
    <>
      <span className={cx('grid sm:grid-cols-[2fr_3fr] sm:gap-4', speakLang ? 'gap-0' : 'gap-0.5')}>
        {speakLang ? (
          <SpeakableTerm term={card.term} lang={speakLang}>
            {term}
          </SpeakableTerm>
        ) : (
          <span className="text-start font-semibold wrap-anywhere" lang={deck.termLang} dir="auto">
            {term}
          </span>
        )}
        <span
          className={cx(
            'text-start wrap-anywhere text-ink-2',
            speakLang && 'pb-2.5 select-text sm:py-3',
          )}
          lang={deck.defLang}
          dir="auto"
        >
          <Highlight text={card.definition} query={highlight} />
        </span>
      </span>
      {meta && <span className="mt-1 block text-[0.875rem] text-ink-3">{meta}</span>}
    </>
  )
  return (
    <motion.li
      data-card={card.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.18 } }}
      className={cx(
        'flex scroll-my-24 items-center border-t border-line py-2 pr-2 pl-4 transition-colors duration-700 first:rounded-t-2xl first:border-t-0 last:rounded-b-2xl',
        highlighted && 'bg-sun-soft',
      )}
    >
      {to ? (
        <Link
          to={to}
          className="-my-2 -ml-4 block min-w-0 flex-1 rounded-l-2xl py-3 pl-4 hover:text-ink"
        >
          {text}
        </Link>
      ) : (
        <div className={cx('min-w-0 flex-1', speakLang ? '-my-2' : 'py-1')}>{text}</div>
      )}
      {children}
    </motion.li>
  )
}
