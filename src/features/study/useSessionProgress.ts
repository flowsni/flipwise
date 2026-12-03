import { db, type StudyMode, sessionId, useCachedLiveQuery } from '@/db'
import { type SessionProgress, sessionProgress } from './sessionProgress'

/**
 * Resumable session of a deck's study mode: `undefined` while loading, `null` when there is none
 * (or the study page would not resume it), otherwise its progress.
 */
export function useSessionProgress(
  deckId: string | undefined,
  mode: StudyMode,
): SessionProgress | null | undefined {
  return useCachedLiveQuery(`session:${deckId}:${mode}`, async () => {
    if (!deckId) return null
    const [saved, cardIds] = await Promise.all([
      db.sessions.get(sessionId(deckId, mode)),
      db.cards.where('deckId').equals(deckId).primaryKeys(),
    ])
    return saved ? sessionProgress(mode, saved.state, new Set(cardIds)) : null
  }, [deckId, mode])
}
