import { motion } from 'motion/react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router'
import { useSettingsSheet } from '@/app/SettingsContext'
import { type DeckSummary, useDeckSummaries, useHardCards } from '@/db'
import {
  Button,
  cx,
  enterSpring,
  IconButton,
  IconChevronRight,
  IconFlame,
  IconPlus,
  IconSearch,
  IconSettings,
  Logo,
  MotionLink,
  pressProps,
  Ring,
  TopBar,
  useToastPlacement,
} from '@/design'
import { t } from '@/i18n/ru'
import { DeckChips } from './DeckChips'
import { FirstRun } from './FirstRun'
import { InstallHint } from './InstallHint'

/** With more decks than this the tiles shrink to one line, so the list stays scannable. */
const COMPACT_FROM = 12

export function HomePage() {
  const decks = useDeckSummaries()
  const hard = useHardCards()
  const navigate = useNavigate()
  const settings = useSettingsSheet()
  // shortcut: also lifts toasts at ≥640px, where the bottom button is hidden; add an `sm` rule
  // if that gets in the way.
  useToastPlacement('raised')

  // Render only once everything is loaded: a search icon or a «Трудные» pill that arrives
  // later would shift the page.
  if (!decks || hard === undefined) return null

  return (
    <>
      <TopBar
        left={<Logo />}
        right={
          <>
            {!!decks.length && (
              <IconButton label={t.search.open} onClick={() => navigate('/search')}>
                <IconSearch />
              </IconButton>
            )}
            <IconButton label={t.app.settings} onClick={() => settings.open()}>
              <IconSettings />
            </IconButton>
          </>
        }
      />
      <main className="mx-auto max-w-5xl pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] pt-4 pb-28 sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))]">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h1 className="text-[2rem] leading-tight font-[750] tracking-[-0.03em] sm:text-[2.4rem]">
            {t.home.title}
          </h1>
          <Button
            variant="primary"
            size="md"
            className="max-sm:hidden"
            onClick={() => navigate('/new')}
          >
            <IconPlus size={20} />
            {t.home.create}
          </Button>
        </div>

        <InstallHint />

        {!!hard.length && (
          <Link
            to="/hard"
            className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-bad-soft px-4 text-[0.9375rem] font-semibold text-bad transition-opacity hover:opacity-85"
          >
            <IconFlame size={18} />
            {t.hard.open(hard.length)}
            <IconChevronRight size={16} />
          </Link>
        )}

        {decks.length === 0 && <FirstRun />}

        {decks.length > 0 && (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {decks.map((summary, i) => (
              <motion.li
                key={summary.deck.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...enterSpring,
                  delay: Math.min(i, 8) * 0.04,
                }}
              >
                <DeckTile summary={summary} compact={decks.length > COMPACT_FROM} />
              </motion.li>
            ))}
          </ul>
        )}
      </main>

      {/* Primary action in the thumb zone on phones. A portal: while the page transition has a
          transform, `fixed` inside it would stick to the bottom of the whole list. */}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-safe sm:hidden">
          <Button
            variant="primary"
            size="lg"
            block
            className="pointer-events-auto mb-1"
            onClick={() => navigate('/new')}
          >
            <IconPlus size={22} />
            {t.home.create}
          </Button>
        </div>,
        document.body,
      )}
    </>
  )
}

function DeckTile({ summary, compact }: { summary: DeckSummary; compact: boolean }) {
  const { deck, cardCount, mastered } = summary
  const pct = cardCount ? mastered / cardCount : 0
  return (
    <MotionLink
      to={`/deck/${deck.id}`}
      {...pressProps}
      className={cx(
        'raised relative flex overflow-hidden rounded-card select-none [-webkit-touch-callout:none] transition-[translate] outline-offset-4 hover:-translate-y-[3px]',
        compact
          ? 'min-h-14 items-center gap-3 px-3.5 py-3'
          : 'flex-col justify-between p-5 sm:min-h-40',
      )}
    >
      {compact ? (
        <>
          <h2 dir="auto" className="min-w-0 flex-1 truncate font-semibold">
            {deck.title}
          </h2>
          <span className="shrink-0 text-[0.875rem] text-ink-2">{t.plural.cards(cardCount)}</span>
          {/* An empty deck keeps the ring's place, so the counts stay aligned. */}
          {cardCount > 0 ? <Ring value={pct} size={32} stroke={4} /> : <span className="size-8" />}
        </>
      ) : (
        <>
          <span
            className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-coral/10 blur-2xl"
            aria-hidden="true"
          />
          <div className="flex items-start gap-3">
            <h2
              dir="auto"
              className="line-clamp-2 flex-1 text-[1.2rem] leading-snug font-semibold tracking-tight"
            >
              {deck.title}
            </h2>
            {cardCount > 0 && (
              <Ring value={pct} size={48} stroke={5}>
                <span className="text-[0.75rem] font-semibold text-ink-2">
                  {Math.round(pct * 100)}%
                </span>
              </Ring>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[0.9375rem] text-ink-2">
            <span className="font-medium text-ink">{t.plural.cards(cardCount)}</span>
            <span aria-hidden="true">·</span>
            <DeckChips deck={deck} />
          </div>
        </>
      )}
      {cardCount > 0 && <span className="sr-only">{t.home.mastered(mastered, cardCount)}</span>}
    </MotionLink>
  )
}
