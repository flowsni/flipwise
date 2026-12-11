import Dexie from 'dexie'
import { afterEach, expect, it } from 'vitest'
import { db, FlipwiseDB } from './db'
import { createDeck, deleteDeck, restoreSnapshot } from './decks'
import { getMatchBest, saveMatchBest } from './matchRecords'

const meta = { title: 'D', termLang: 'en', defLang: 'ru', level: 'A1' as const }

afterEach(async () => {
  await Promise.all([db.decks.clear(), db.matchRecords.clear()])
})

it.each([
  [9000, 12000],
  [12000, 9000],
])('keeps the faster concurrent finish (%i, %i)', async (a, b) => {
  const id = await createDeck(meta)
  await Promise.all([saveMatchBest(id, 6, a), saveMatchBest(id, 6, b)])
  expect(await getMatchBest(id, 6)).toBe(9000)
  expect(await saveMatchBest(id, 6, 12500)).toBe(9000)
})

it('isolates decks and round sizes, including deck deletion and undo', async () => {
  const id = await createDeck(meta)
  const other = await createDeck(meta)
  await saveMatchBest(id, 2, 2000)
  await saveMatchBest(id, 3, 3000)
  await saveMatchBest(other, 2, 5000)

  const snapshot = await deleteDeck(id)
  expect(await getMatchBest(id, 2)).toBeUndefined()
  await expect(saveMatchBest(id, 2, 1000)).rejects.toThrow('Deck not found')
  expect(await getMatchBest(other, 2)).toBe(5000)

  await restoreSnapshot(snapshot)
  expect(await getMatchBest(id, 2)).toBe(2000)
  expect(await getMatchBest(id, 3)).toBe(3000)
})

it('opens a v1 database with existing data and adds an empty record table', async () => {
  const old = new Dexie('upgrade-match-test')
  old.version(1).stores({
    decks: 'id, updatedAt',
    cards: 'id, deckId, [deckId+position]',
    progress: 'cardId, deckId',
    sessions: 'id, deckId',
  })
  const original = { ...meta, id: 'existing', createdAt: 1, updatedAt: 1 }
  await old.table('decks').add(original)
  old.close()
  const upgraded = new FlipwiseDB(old.name)
  try {
    expect(await upgraded.decks.get(original.id)).toEqual(original)
    expect(await upgraded.matchRecords.count()).toBe(0)
  } finally {
    await upgraded.delete()
  }
})
