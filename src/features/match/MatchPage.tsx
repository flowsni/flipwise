import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { NotFound } from '@/app/RouteError'
import { useBack } from '@/app/useBack'
import { type Card, type Deck, getMatchBest, saveMatchBest, useDeck, useDeckCards } from '@/db'
import { Button, IconShuffle } from '@/design'
import { StudyShell } from '@/features/study/StudyShell'
import { t } from '@/i18n/ru'
import { MatchBoard } from './MatchBoard'
import { elapsedMs, type MatchRound, pickTile, prepareTiles, startRound } from './matchEngine'

const FINISH_DELAY = 450

export function MatchPage() {
  const { deckId } = useParams()
  const deck = useDeck(deckId)
  const cards = useDeckCards(deckId)
  if (deck === null) return <NotFound />
  if (!deck || !cards)
    return (
      <p role="status" className="p-6 text-center">
        {t.app.loading}
      </p>
    )
  return <Match key={deck.id} deck={deck} cards={cards} />
}

function BestTime({ deckId, count, score }: { deckId: string; count: number; score?: number }) {
  const [best, setBest] = useState<number>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    const request =
      score === undefined ? getMatchBest(deckId, count) : saveMatchBest(deckId, count, score)
    request.then(
      (value) => {
        if (current) setBest(value)
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [deckId, count, score])
  if (failed && score !== undefined) return <p role="status">{t.match.saveFailed}</p>
  if (best === undefined) return null
  return (
    <p className="text-ink-2">
      {t.match.best} · <strong className="text-ink tabular-nums">{t.match.seconds(best)}</strong>
    </p>
  )
}

function Match({ deck, cards }: { deck: Deck; cards: Card[] }) {
  const back = useBack(`/deck/${deck.id}`)
  const initialTiles = useMemo(() => prepareTiles(cards), [cards])
  const [round, setRound] = useState<MatchRound | null>(null)
  const pick = useCallback((index: number) => {
    const now = Date.now()
    setRound((current) => current && pickTile(current, index, now))
  }, [])
  const resultTitle = useRef<HTMLHeadingElement>(null)
  const finishedAt = round?.finishedAt
  // The board stays a moment after the last pair, so that pair shows green like the others.
  const [revealedAt, setRevealedAt] = useState<number | null>(null)
  useEffect(() => {
    if (finishedAt == null) return
    const timer = setTimeout(() => setRevealedAt(finishedAt), FINISH_DELAY)
    return () => clearTimeout(timer)
  }, [finishedAt])
  useEffect(() => {
    if (revealedAt != null) resultTitle.current?.focus()
  }, [revealedAt])
  const count = (round?.tiles ?? initialTiles).length / 2
  const playing = round !== null && (finishedAt == null || revealedAt !== finishedAt)
  const start = () => {
    const tiles = round ? prepareTiles(cards) : initialTiles
    setRound(tiles.length >= 4 ? startRound(tiles, Date.now()) : null)
  }
  return (
    <StudyShell
      onClose={back}
      progress={playing ? round.matched.length / count : undefined}
      label={playing ? t.study.progress(round.matched.length, count) : undefined}
    >
      {playing ? (
        <MatchBoard deck={deck} round={round} onPick={pick} />
      ) : (
        <section className="raised mx-auto mt-6 flex w-full max-w-md flex-col items-center gap-4 rounded-card px-5 py-8 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-good-soft text-good">
            <IconShuffle size={28} />
          </span>
          {round && finishedAt != null ? (
            <>
              <h1 ref={resultTitle} tabIndex={-1} className="text-2xl font-bold tracking-tight">
                {t.match.finished}
              </h1>
              <p className="text-5xl font-bold tracking-tight tabular-nums">
                {t.match.seconds(elapsedMs(round, finishedAt))}
              </p>
              <p>
                {t.match.errors} · {round.errors}
              </p>
              <BestTime deckId={deck.id} count={count} score={elapsedMs(round, finishedAt)} />
              <Button block variant="primary" onClick={start}>
                {t.match.again}
              </Button>
              <Button variant="ghost" onClick={back}>
                {t.learn.toDeck}
              </Button>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-bold tracking-tight">{t.match.title}</h1>
              {count >= 2 ? (
                <>
                  <p className="text-ink-2">{t.match.instructions}</p>
                  <p className="font-semibold">
                    {t.match.pairs(count)} · {t.match.penaltyRule}
                  </p>
                  <BestTime key={count} deckId={deck.id} count={count} />
                  <Button block variant="primary" onClick={start}>
                    {t.scope.start}
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-ink-2">{t.match.insufficient}</p>
                  <Button onClick={back}>{t.learn.toDeck}</Button>
                </>
              )}
            </>
          )}
        </section>
      )}
    </StudyShell>
  )
}
