import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useBack } from '@/app/useBack'
import { db, useCachedLiveQuery } from '@/db'
import { IconButton, IconChevronLeft, SearchField, TopBar } from '@/design'
import { CardRow, cardListClass, Highlight } from '@/features/decks/CardRow'
import { t } from '@/i18n/ru'
import { groupByDeck, searchCards, searchDecks } from '@/lib'

// Sticks under the TopBar: its h-14 plus its pt-safe padding.
const headingClass =
  'sticky top-[calc(3.5rem+max(env(safe-area-inset-top),0.75rem))] z-10 mb-0.5 truncate bg-bg py-1.5 text-[0.9375rem] font-semibold tracking-tight text-ink-2'

export function SearchPage() {
  const back = useBack('/')
  // The query lives in the URL so «Назад» from a found card returns to the same results.
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  // The field is local and the URL follows after a pause: typing must not re-run the search
  // (and re-mount every row) on each keystroke.
  const [text, setText] = useState(query)
  const data = useCachedLiveQuery('search', async () => {
    const [decks, cards] = await Promise.all([
      db.decks.orderBy('updatedAt').reverse().toArray(),
      db.cards.toArray(),
    ])
    return { decks, cards }
  }, [])
  const hits = useMemo(
    () => (data ? searchCards(data.cards, data.decks, query) : []),
    [data, query],
  )
  const groups = groupByDeck(hits)
  const deckHits = useMemo(() => (data ? searchDecks(data.decks, query) : []), [data, query])
  const cardCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const card of data?.cards ?? []) {
      counts.set(card.deckId, (counts.get(card.deckId) ?? 0) + 1)
    }
    return counts
  }, [data])
  const setQuery = (q: string) =>
    setParams(q ? { q } : {}, { replace: true, preventScrollReset: true })
  // Cleanup cancels the pending update if the user taps a result first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: setParams changes with the URL
  useEffect(() => {
    if (text === query) return
    const timer = setTimeout(() => setQuery(text), 250)
    return () => clearTimeout(timer)
  }, [text, query])

  return (
    <>
      <TopBar
        left={
          <IconButton label={t.app.back} onClick={back}>
            <IconChevronLeft />
          </IconButton>
        }
        center={
          <SearchField
            autoFocus
            aria-label={t.search.label}
            placeholder={t.search.placeholder}
            value={text}
            onChange={setText}
            clearLabel={t.search.clear}
            onClear={() => {
              setText('')
              setQuery('')
            }}
          />
        }
      />
      <main className="mx-auto max-w-3xl px-4 pt-3 pb-16 sm:px-6">
        {!query.trim() && <p className="mt-6 text-center text-ink-2">{t.search.hint}</p>}
        {query.trim() && data && (
          <p className="mb-4 text-[0.9375rem] text-ink-2" aria-live="polite">
            {hits.length
              ? t.search.found(hits.length)
              : deckHits.length
                ? t.search.foundDecks(deckHits.length)
                : t.search.empty(query.trim())}
          </p>
        )}
        {!!deckHits.length && (
          <section className="mb-8" aria-label={t.search.decks}>
            <h2 className={headingClass}>{t.search.decks}</h2>
            <ul className={cardListClass}>
              {deckHits.map((deck) => (
                <li key={deck.id} className="border-t border-line first:border-t-0">
                  <Link
                    to={`/deck/${deck.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 rounded-2xl px-4 py-3 hover:text-ink"
                  >
                    <span dir="auto" className="min-w-0 font-semibold wrap-anywhere">
                      <Highlight text={deck.title} query={query} />
                    </span>
                    <span className="shrink-0 text-[0.875rem] text-ink-3">
                      {t.plural.cards(cardCounts.get(deck.id) ?? 0)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {groups.map(({ deck, hits }) => (
          <section key={deck.id} className="mb-8" aria-label={deck.title}>
            <h2 dir="auto" className={headingClass}>
              {deck.title}
            </h2>
            <ul className={cardListClass}>
              {hits.map(({ card }) => (
                <CardRow
                  key={card.id}
                  card={card}
                  deck={deck}
                  highlight={query}
                  to={`/deck/${deck.id}?card=${encodeURIComponent(card.id)}`}
                />
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  )
}
