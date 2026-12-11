export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type Level = (typeof LEVELS)[number]

export interface Deck {
  id: string
  title: string
  description?: string
  termLang: string
  defLang: string
  level: Level
  createdAt: number
  updatedAt: number
}

export interface ExampleItem {
  text: string
  translation: string
}

export interface CardExamples {
  items: ExampleItem[]
  provider: string
  model: string
  createdAt: number
  /** Level the examples were written for; older examples use the deck's level. */
  level?: Level
  /** Translation the examples were made for; older examples don't record it. */
  definition?: string
}

export interface Card {
  id: string
  deckId: string
  position: number
  term: string
  definition: string
  /** Reserved for images on cards (post-MVP). */
  imageId?: string
  examples?: CardExamples
  createdAt: number
  updatedAt: number
}

export type FlashStatus = 'new' | 'learning' | 'known'

export interface Progress {
  cardId: string
  deckId: string
  flash: FlashStatus
  /** 0 = multiple choice, 1 = written, 2 = learned. */
  learnStage: 0 | 1 | 2
  correct: number
  wrong: number
  lastSeenAt: number
  /** Personal favourite. Not part of shared decks; deleted together with the card. */
  starred?: boolean
}

export interface MatchRecord {
  deckId: string
  pairCount: number
  elapsedMs: number
}

export type StudyMode = 'learn' | 'test' | 'flashcards'

export interface StudySession {
  /** `${deckId}:${mode}` — one active session per deck and mode. */
  id: string
  deckId: string
  mode: StudyMode
  state: unknown
  updatedAt: number
}

export type AnswerSide = 'term' | 'definition'
