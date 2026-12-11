import { animate, useReducedMotion } from 'motion/react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Deck } from '@/db'
import { cx, IconCheck } from '@/design'
import { langOf } from '@/features/study/cards'
import { t } from '@/i18n/ru'
import { MatchClock } from './MatchClock'
import type { MatchRound } from './matchEngine'

type TileState = 'idle' | 'selected' | 'wrong' | 'matched'

// Same language as Learn and Test: green is right, red is wrong, so a plain pick uses plum.
const fill: Record<TileState, string> = {
  idle: 'raised duration-100',
  selected: 'bg-plum-soft text-plum-ink duration-100',
  wrong: 'bg-bad-soft duration-100',
  // The pair shows green for a moment, then fades in place so nothing around it moves.
  matched:
    'invisible scale-95 bg-good-soft opacity-0 delay-150 duration-300 motion-reduce:scale-100',
}
const border: Record<TileState, string> = {
  idle: 'border-transparent hover:border-line',
  selected: 'border-plum-ink',
  wrong: 'border-bad',
  matched: 'border-good',
}

const Tile = memo(function Tile({
  index,
  text,
  lang,
  state,
  onPick,
}: {
  index: number
  text: string
  lang: string
  state: TileState
  onPick: (index: number) => void
}) {
  const [pressed, setPressed] = useState(false)
  const release = () => setPressed(false)
  const selected = state === 'selected'
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={selected}
      disabled={state === 'matched'}
      onPointerDown={(event) => {
        if (event.isPrimary && event.button === 0) setPressed(true)
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onClick={() => onPick(index)}
      className={cx(
        'relative min-h-20 min-w-0 touch-manipulation select-none rounded-2xl border-2 px-4 py-5 text-center font-medium leading-snug wrap-anywhere hyphens-auto transition-[scale,opacity,visibility] motion-reduce:transition-[opacity,visibility]',
        fill[state],
        pressed ? 'motion-safe:scale-[0.97] border-line' : border[state],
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
  const reduce = useReducedMotion()
  const { wrong } = round
  // Every mistake is a new pair array, so the same two tiles shake again on a repeated mistake.
  useEffect(() => {
    if (!wrong || reduce || !grid.current) return
    const buttons = grid.current.querySelectorAll('button')
    for (const index of wrong) {
      const button = buttons[index]
      if (button) animate(button, { x: [0, -6, 6, -4, 4, 0] }, { duration: 0.3 })
    }
  }, [wrong, reduce])
  return (
    <>
      <div className="mb-4 grid items-baseline gap-x-3 min-[26rem]:grid-cols-[1fr_auto]">
        <h1 className="text-xl font-bold tracking-tight">{t.match.title}</h1>
        <div className="flex items-baseline justify-end gap-2 whitespace-nowrap">
          <span role="status" className="min-w-[4ch] text-right text-sm font-semibold text-bad">
            {wrong && t.match.penalty}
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
            state={
              round.matched.includes(tile.cardId)
                ? 'matched'
                : round.selected === index
                  ? 'selected'
                  : wrong?.includes(index)
                    ? 'wrong'
                    : 'idle'
            }
            onPick={onPick}
          />
        ))}
      </div>
    </>
  )
}
