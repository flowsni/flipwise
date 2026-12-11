import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { Deck } from '@/db'
import { cx, IconCheck } from '@/design'
import { langOf } from '@/features/study/cards'
import { t } from '@/i18n/ru'
import { MatchClock } from './MatchClock'
import type { MatchRound } from './matchEngine'

const Tile = memo(function Tile({
  index,
  text,
  lang,
  selected,
  matched,
  onPick,
}: {
  index: number
  text: string
  lang: string
  selected: boolean
  matched: boolean
  onPick: (index: number) => void
}) {
  const [pressed, setPressed] = useState(false)
  const release = () => setPressed(false)
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={selected}
      disabled={matched}
      onPointerDown={(event) => {
        if (event.isPrimary && event.button === 0) setPressed(true)
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onClick={() => onPick(index)}
      className={cx(
        'raised relative min-h-20 min-w-0 touch-manipulation select-none rounded-2xl border-2 px-4 py-5 text-center font-medium leading-snug [overflow-wrap:anywhere]',
        pressed ? 'border-good bg-good-soft' : selected ? 'border-primary' : 'border-transparent',
        selected && 'text-primary',
        matched && 'invisible',
      )}
    >
      {text}
      {selected && <IconCheck size={14} className="absolute right-1 top-1" />}
    </button>
  )
})

export function MatchBoard({
  deck,
  round,
  onPick,
}: {
  deck: Deck
  round: MatchRound
  onPick: (index: number) => void
}) {
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    grid.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [])
  // Keep the focused tile's index through the commit where it becomes disabled.
  const focusFrom = useRef<number | null>(null)
  useLayoutEffect(() => {
    const from = focusFrom.current
    if (from === null || !grid.current) return
    const buttons = Array.from(grid.current.querySelectorAll('button'))
    if (round.matched.includes(round.tiles[from]?.cardId ?? '')) {
      buttons
        .map((button, index) => ({ button, distance: Math.abs(index - from) }))
        .filter(({ button }) => !button.disabled)
        .sort((a, b) => a.distance - b.distance)[0]
        ?.button.focus({ preventScroll: true })
    }
    focusFrom.current = null
  }, [round])
  return (
    <>
      <div className="mb-4 grid items-baseline gap-x-3 min-[26rem]:grid-cols-[1fr_auto]">
        <h1 className="text-xl font-bold tracking-tight">{t.match.title}</h1>
        <div className="flex items-baseline justify-end gap-2 whitespace-nowrap">
          <span role="status" className="min-w-[4ch] text-right text-sm font-semibold text-bad">
            {round.lastPickWasError && t.match.penalty}
          </span>
          <MatchClock round={round} />
        </div>
      </div>
      <div
        ref={grid}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
        onClickCapture={() => {
          const buttons = grid.current?.querySelectorAll('button')
          if (buttons && document.activeElement instanceof HTMLButtonElement)
            focusFrom.current = Array.from(buttons).indexOf(document.activeElement)
        }}
      >
        {round.tiles.map((tile, index) => (
          <Tile
            key={`${tile.side}:${tile.cardId}`}
            index={index}
            text={tile.text}
            lang={langOf(deck, tile.side)}
            selected={round.selected === index}
            matched={round.matched.includes(tile.cardId)}
            onPick={onPick}
          />
        ))}
      </div>
    </>
  )
}
