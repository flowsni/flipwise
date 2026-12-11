import { db } from './db'

export async function getMatchBest(deckId: string, pairCount: number): Promise<number | undefined> {
  return (await db.matchRecords.get([deckId, pairCount]))?.elapsedMs
}

export function saveMatchBest(
  deckId: string,
  pairCount: number,
  elapsedMs: number,
): Promise<number> {
  return db.transaction('rw', db.decks, db.matchRecords, async () => {
    // A round can finish after the deck was deleted in another tab.
    if (!(await db.decks.get(deckId))) throw new Error('Deck not found')
    const previous = await getMatchBest(deckId, pairCount)
    if (previous !== undefined && previous <= elapsedMs) return previous
    await db.matchRecords.put({ deckId, pairCount, elapsedMs })
    return elapsedMs
  })
}
