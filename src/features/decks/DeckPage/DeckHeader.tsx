import type { Deck } from '@/db'
import { Ring } from '@/design'
import { DeckChips } from '@/features/decks/DeckChips'
import { t } from '@/i18n/ru'

// Long titles (from before MAX_TITLE, or a backup) step down so they do not fill the screen.
const titleSize = (title: string) =>
  title.length <= 40
    ? 'text-[1.9rem] sm:text-[2.2rem]'
    : title.length <= 80
      ? 'text-[1.5rem] sm:text-[1.75rem]'
      : 'text-[1.25rem] sm:text-[1.5rem]'

export function DeckHeader({
  deck,
  cardCount,
  mastered,
}: {
  deck: Deck
  cardCount: number
  mastered: number
}) {
  return (
    <header className="mb-6 flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <h1
          dir="auto"
          className={`leading-tight font-[750] tracking-[-0.03em] wrap-anywhere hyphens-auto ${titleSize(deck.title)}`}
        >
          {deck.title}
        </h1>
        {deck.description && (
          <p className="mt-1 whitespace-pre-line text-ink-2" dir="auto">
            {deck.description}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.9375rem] text-ink-2">
          <span>
            {t.plural.cards(cardCount)}
            {cardCount > 0 && ` · ${t.home.masteredInline(mastered, cardCount)}`}
          </span>
          {/* One unit: the level must not wrap onto a line of its own. */}
          <span className="flex gap-2">
            <DeckChips deck={deck} />
          </span>
        </div>
      </div>
      {cardCount > 0 && (
        <Ring value={mastered / cardCount} size={60} stroke={6}>
          <span className="text-[0.8125rem] font-semibold">
            {Math.round((mastered / cardCount) * 100)}%
          </span>
        </Ring>
      )}
    </header>
  )
}
