import type { AnswerSide } from '@/db'
import type { LearnCard } from '@/features/study/cards'
import { MAX_PAIRS, type Rng, shuffle } from '@/lib'

export interface MatchTile {
  cardId: string
  side: AnswerSide
  text: string
}

export interface MatchRound {
  tiles: MatchTile[]
  startedAt: number
  finishedAt: number | null
  selected: number | null
  matched: string[]
  errors: number
  // The two tiles of the last attempt when it was a mistake; cleared by the next pick.
  wrong: readonly [number, number] | null
}

function visibleKey(text: string): string {
  return text.trim().replace(/\s+/gu, ' ').toLowerCase().normalize('NFC')
}

function pickCards(cards: readonly LearnCard[], rng: Rng): LearnCard[] {
  const picked: LearnCard[] = []
  const used = new Map<string, number>()
  const candidates = []
  for (const card of shuffle(cards, rng)) {
    const term = visibleKey(card.term)
    const definition = visibleKey(card.definition)
    if (!term || !definition || term === definition) continue
    candidates.push({ card, term, definition })
    if (used.has(term) || used.has(definition)) continue
    picked.push(card)
    used.set(term, 1 << used.size)
    used.set(definition, 1 << used.size)
    if (picked.length === MAX_PAIRS) return picked
  }

  if (picked.length === candidates.length) return picked
  // Every remaining card touches a word in the greedy selection (at most ten words).
  // Group by the other word: each group can contribute at most one card.
  const groups = new Map<string, Map<number, LearnCard>>()
  const freeCounts = new Map<number, number>()
  for (const { card, term, definition } of candidates) {
    const termBit = used.get(term) ?? 0
    const definitionBit = used.get(definition) ?? 0
    const mask = termBit | definitionBit
    const word = termBit ? definition : term
    let options = groups.get(word)
    if (options?.has(mask)) continue
    // At most five other pairs can occupy free words. Six alternatives per used word suffice.
    if (!termBit || !definitionBit) {
      const count = freeCounts.get(mask) ?? 0
      if (count === MAX_PAIRS) continue
      freeCounts.set(mask, count + 1)
    }
    if (!options) {
      options = new Map()
      groups.set(word, options)
    }
    options.set(mask, card)
  }

  // With the same used-word mask, the larger selection always wins for future groups.
  const bestByMask: (LearnCard[] | undefined)[] = Array(1 << used.size)
  bestByMask[0] = []
  let best = picked
  for (const options of groups.values()) {
    for (let mask = bestByMask.length - 1; mask >= 0; mask--) {
      const current = bestByMask[mask]
      if (!current) continue
      for (const [needed, card] of options) {
        if (mask & needed) continue
        const nextMask = mask | needed
        const prior = bestByMask[nextMask]
        if (prior && prior.length > current.length) continue
        const next = [...current, card]
        bestByMask[nextMask] = next
        if (next.length === MAX_PAIRS) return next
        if (next.length > best.length) best = next
      }
    }
  }
  return best
}

export function prepareTiles(cards: readonly LearnCard[], rng: Rng = Math.random): MatchTile[] {
  const tiles = pickCards(cards, rng).flatMap((card) =>
    (['term', 'definition'] as const).map((side) => ({ cardId: card.id, side, text: card[side] })),
  )
  return shuffle(tiles, rng)
}

export function startRound(tiles: MatchTile[], now: number): MatchRound {
  return {
    tiles,
    startedAt: now,
    finishedAt: null,
    selected: null,
    matched: [],
    errors: 0,
    wrong: null,
  }
}

export function pickTile(round: MatchRound, index: number, now: number): MatchRound {
  const tile = round.tiles[index]
  if (!tile || round.finishedAt !== null || round.matched.includes(tile.cardId)) return round
  if (round.selected === index) return { ...round, selected: null, wrong: null }
  if (round.selected === null) return { ...round, selected: index, wrong: null }
  const first = round.tiles[round.selected]!
  if (first.cardId !== tile.cardId || first.side === tile.side) {
    return { ...round, selected: null, errors: round.errors + 1, wrong: [round.selected, index] }
  }
  const matched = [...round.matched, tile.cardId]
  const finishedAt = matched.length * 2 === round.tiles.length ? now : null
  return { ...round, selected: null, matched, finishedAt, wrong: null }
}

export function elapsedMs(round: MatchRound, now: number): number {
  return Math.max(0, (round.finishedAt ?? now) - round.startedAt) + round.errors * 1000
}
