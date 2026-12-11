import { describe, expect, it } from 'vitest'
import type { LearnCard } from '@/features/study/cards'
import { seededRng } from '@/lib'
import { elapsedMs, pickTile, prepareTiles, startRound } from './matchEngine'

const inOrder = () => 0.999999

function cards(pairs: [string, string][]): LearnCard[] {
  return pairs.map(([term, definition], index) => ({ id: String(index), term, definition }))
}

describe('prepareTiles', () => {
  it('replaces a conflicting first card, even when both conflicts cross sides', () => {
    const tiles = prepareTiles(
      cards([
        ['A', 'B'],
        ['C', ' a '],
        ['b', 'D'],
      ]),
      inOrder,
    )
    expect(tiles.map((tile) => tile.cardId)).toEqual(['1', '1', '2', '2'])
  })

  it('retains the available pair count and never changes the deck', () => {
    for (const count of [0, 1, 2, 5, 6, 600]) {
      const deck = cards(Array.from({ length: count }, (_, i) => [`term ${i}`, `def ${i}`]))
      const snapshot = [...deck]
      const tiles = prepareTiles(deck, seededRng(1))
      expect(tiles).toHaveLength(2 * Math.min(count, 6))
      if (count === 600) expect(tiles.some((tile) => Number(tile.cardId) > 250)).toBe(true)
      expect(deck).toEqual(snapshot)
    }
  })

  it('skips blank, visually identical and ambiguous sides across the whole field', () => {
    const deck = cards([
      ['Term One', 'One'],
      [' term   ONE ', 'Two'],
      ['X', ' ONE '],
      [' É ', 'e\u0301'],
      ['empty', '  '],
      [' term   ONE ', 'Two'],
    ])
    const tiles = prepareTiles(deck, inOrder)
    expect(tiles).toHaveLength(4)
    expect(
      new Set(tiles.map((tile) => tile.text.trim().replace(/\s+/gu, ' ').toLowerCase())).size,
    ).toBe(4)
  })

  it('finds six pairs even when every greedy pair blocks two better choices', () => {
    const deck = cards([
      ['A', 'B'],
      ['C', 'D'],
      ['E', 'F'],
      ['A', '1'],
      ['B', '2'],
      ['C', '3'],
      ['D', '4'],
      ['E', '5'],
      ['F', '6'],
    ])
    expect(prepareTiles(deck, inOrder)).toHaveLength(12)
  })
})

describe('pickTile', () => {
  const tiles = prepareTiles(
    cards([
      ['A', 'B'],
      ['A', 'C'],
      ['D', 'B'],
    ]),
    inOrder,
  )

  it('deselects the same tile, charges each mistake once and accepts the next pick immediately', () => {
    let round = startRound(tiles, 0)
    for (const index of [1, 1, 0, 2]) round = pickTile(round, index, 100)
    expect(round.lastPickWasError).toBe(true)
    round = pickTile(round, 3, 100)
    expect(round.lastPickWasError).toBe(false)
    expect(round).toMatchObject({ selected: 3, errors: 1, matched: [], finishedAt: null })
    expect(elapsedMs(round, 200)).toBe(1200)
    round = pickTile(round, 2, 1250)
    expect(round).toMatchObject({ selected: null, matched: ['2'] })
    expect(pickTile(round, 3, 1500)).toBe(round)
    round = pickTile(pickTile(round, 1, 1900), 0, 2103)
    expect(round.finishedAt).toBe(2103)
    expect(elapsedMs(round, 30000)).toBe(3103)
    expect(pickTile(round, 0, 30000)).toBe(round)
  })
})
