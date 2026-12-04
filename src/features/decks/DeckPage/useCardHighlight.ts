import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Card } from '@/db'

const NONE: ReadonlySet<string> = new Set()

/**
 * Scrolls to cards and flashes them: arriving from search (?card=<id>), or after an import.
 * Waits until the list is on screen (`ready`) and the live query has brought the cards.
 */
export function useCardHighlight(cards: Card[] | undefined, ready: boolean) {
  const [params, setParams] = useSearchParams()
  const [pending, setPending] = useState<string[] | null>(null)
  const [highlight, setHighlight] = useState(NONE)
  const target = params.get('card')

  useEffect(() => {
    if (!target || !ready || !cards) return
    setParams({}, { replace: true, preventScrollReset: true })
    if (cards.some((c) => c.id === target)) setPending([target])
  }, [target, ready, cards, setParams])

  useEffect(() => {
    const first = pending?.[0]
    if (!first || !ready || !cards?.some((c) => c.id === first)) return
    setPending(null)
    setHighlight(new Set(pending))
    requestAnimationFrame(() =>
      document
        .querySelector(`#deck-cards [data-card="${CSS.escape(first)}"]`)
        ?.scrollIntoView({ block: 'center' }),
    )
  }, [pending, ready, cards])

  // Its own effect: the ones above re-run on every list change and would cancel the timer.
  useEffect(() => {
    if (!highlight.size) return
    const timer = setTimeout(() => setHighlight(NONE), 2200)
    return () => clearTimeout(timer)
  }, [highlight])

  const flash = useCallback((ids: string[]) => setPending(ids), [])
  return { highlight, flash }
}
