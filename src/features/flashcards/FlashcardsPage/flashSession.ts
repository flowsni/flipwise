import type { Card, FlashStatus } from '@/db'
import type { SwipeDir } from '@/features/flashcards/SwipeCard'
import type { FlashContent } from '@/features/flashcards/sentences'
import type { StudyScope } from '@/features/study/scope'
import { hasExamples } from '@/lib'

export interface HistoryEntry {
  cardId: string
  /** Queue position the card was shown at, so undo returns exactly there. */
  index: number
  dir: SwipeDir
  prev: FlashStatus
}

export interface FlashSession {
  queue: string[]
  index: number
  history: HistoryEntry[]
  /** Which example each card shows this round; kept here so undo brings back the same one. */
  picked: Map<string, number>
  /** Part of the card key: a restart must remount the card even when it starts on the same one. */
  round: number
  enterFrom: SwipeDir | undefined
}

export type RoundSnapshot = Pick<FlashSession, 'queue' | 'index' | 'history' | 'picked'>

/** The stored round. It outranks the settings: resuming shows what the learner was looking at. */
export interface SavedFlash extends RoundSnapshot {
  version: 1
  content: FlashContent
  selection: { scope: StudyScope; ids: string[] }
}

// `history`, not `index > 0`: deleted cards are skipped, which moves the index without a swipe.
export const flashUnfinished = (s: Pick<FlashSession, 'history' | 'index' | 'queue'>) =>
  s.history.length > 0 && s.index < s.queue.length

export const acceptFlashSession = (s: Partial<SavedFlash>) =>
  s.version === 1 &&
  !!s.queue?.length &&
  Array.isArray(s.history) &&
  flashUnfinished(s as SavedFlash)

export type FlashAction =
  | { type: 'swiped'; entry: HistoryEntry }
  | { type: 'undone' }
  | { type: 'skipped' }
  | { type: 'reordered'; queue: string[] }
  | { type: 'restarted'; queue: string[]; picked: Map<string, number> }
  | { type: 'restored'; before: RoundSnapshot }

export function createSession(queue: string[], picked: Map<string, number>): FlashSession {
  return { queue, index: 0, history: [], picked, round: 0, enterFrom: undefined }
}

export function flashSessionReducer(s: FlashSession, action: FlashAction): FlashSession {
  switch (action.type) {
    case 'swiped':
      return {
        ...s,
        history: [...s.history, action.entry],
        index: action.entry.index + 1,
        enterFrom: undefined,
      }
    case 'undone': {
      const last = s.history.at(-1)
      if (!last) return s
      return { ...s, history: s.history.slice(0, -1), index: last.index, enterFrom: last.dir }
    }
    case 'skipped':
      return { ...s, index: s.index + 1 }
    case 'reordered':
      return { ...s, queue: action.queue }
    case 'restarted':
      return {
        ...createSession(action.queue, action.picked),
        round: s.round + 1,
      }
    case 'restored':
      return { ...s, ...action.before, round: s.round + 1, enterFrom: undefined }
  }
}

/** Words show any card; sentences need one that still has examples. */
export const showable = (card: Card | undefined, content: FlashContent): card is Card =>
  !!card && (content === 'words' || hasExamples(card))

/** Whether a saved round still has a card to show: deleted ones are skipped on resume. */
export const flashResumable = (s: Partial<SavedFlash>, canShow: (id: string) => boolean) =>
  acceptFlashSession(s) && s.queue!.slice(s.index).some(canShow)

export function sortByPosition(ids: string[], byId: Map<string, Card>): string[] {
  return ids.slice().sort((a, b) => (byId.get(a)?.position ?? 0) - (byId.get(b)?.position ?? 0))
}

export function roundResults(history: HistoryEntry[], queue: string[]) {
  const verdicts = new Map(history.map((h) => [h.cardId, h.dir]))
  return {
    known: [...verdicts.values()].filter((d) => d === 1).length,
    learning: queue.filter((id) => verdicts.get(id) === -1),
  }
}
