import type { StudyMode } from '@/db'
import { flashResumable, type SavedFlash } from '@/features/flashcards/FlashcardsPage/flashSession'
import { acceptLearnSession, isLearned, type LearnState } from '@/features/learn/learnEngine'
import { isAnswered } from '@/features/test/testGenerator'
import { acceptTestSession, type TestState } from '@/features/test/testState'

export interface SessionProgress {
  round?: number
  done: number
  total: number
}

/**
 * Progress of a mode's saved session, or `null` when the mode's page would not resume it (so the
 * tile must not offer «Продолжить»). The rules come from the engines, so the tile and the study
 * screens cannot disagree. `cardIds` are the deck's current cards: cards deleted while the session
 * was paused are dropped by Learn on resume, so Learn doesn't count them. Flashcards counts the
 * queue as stored, the same numbers its top bar shows.
 */
export function sessionProgress(
  mode: StudyMode,
  state: unknown,
  cardIds: ReadonlySet<string>,
): SessionProgress | null {
  if (typeof state !== 'object' || state === null) return null
  if (mode === 'flashcards') {
    const s = state as SavedFlash
    return flashResumable(s, (id) => cardIds.has(id))
      ? { done: s.index, total: s.queue.length }
      : null
  }
  if (mode === 'learn') {
    const s = state as LearnState
    if (!acceptLearnSession(s)) return null
    const live = s.order.filter((id) => cardIds.has(id))
    return {
      round: s.round?.number ?? 1,
      done: live.filter((id) => isLearned(s, id)).length,
      total: live.length,
    }
  }
  const s = state as TestState
  if (!acceptTestSession(s)) return null
  return {
    done: s.questions.filter((q) => isAnswered(q, s.answers ?? {})).length,
    total: s.questions.length,
  }
}
