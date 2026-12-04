/**
 * Test mode: builds a mixed question set from a deck and grades it.
 * Pure functions; the state is plain JSON so an unfinished test can be resumed.
 */

import type { AnswerSide } from '@/db'
import { answerOf, type LearnCard, pickDistractors, promptOf } from '@/features/study/cards'
import { type MatchResult, matchAnswer, type Rng, shuffle } from '@/lib'

export type QuestionType = 'choice' | 'truefalse' | 'written'
export const QUESTION_TYPES: readonly QuestionType[] = ['choice', 'truefalse', 'written']

export interface TestConfig {
  count: number
  types: QuestionType[]
  answerWith: AnswerSide
}

export interface TestQuestion {
  id: string
  cardId: string
  type: QuestionType
  prompt: string
  answer: string
  options?: string[]
  shown?: string
  isTrue?: boolean
}

export interface TestResultItem {
  question: TestQuestion
  status: TestStatus
  match?: MatchResult
}

export type TestStatus = 'right' | 'almost' | 'wrong' | 'skipped'

export interface TestResult {
  items: TestResultItem[]
  correct: number
  total: number
  percent: number
}

export function defaultQuestionCount(cardCount: number): number {
  return Math.min(20, cardCount)
}

export function generateTest(
  cards: readonly LearnCard[],
  config: TestConfig,
  rng: Rng = Math.random,
  /** Ask only about these cards (e.g. retaking mistakes); distractors still come from the whole deck. */
  onlyCardIds?: readonly string[],
): TestQuestion[] {
  const types = config.types.length ? config.types : ['choice' as const]
  const side = config.answerWith
  const candidates = onlyCardIds ? cards.filter((c) => onlyCardIds.includes(c.id)) : cards
  const picked = shuffle(candidates, rng).slice(
    0,
    Math.max(1, Math.min(config.count, candidates.length)),
  )
  // Spread types evenly, then shuffle the assignment so they are mixed.
  const typePlan = shuffle(
    picked.map((_, i) => types[i % types.length]!),
    rng,
  )

  return picked.map((card, i) => {
    const type = typePlan[i]!
    const answer = answerOf(card, side)
    const base = { id: `q${i}`, cardId: card.id, type, prompt: promptOf(card, side), answer }
    const pool = cards.filter((c) => c.id !== card.id).map((c) => answerOf(c, side))
    if (type === 'choice') {
      return { ...base, options: shuffle([answer, ...pickDistractors(answer, pool, 3, rng)], rng) }
    }
    if (type === 'truefalse') {
      const [wrong] = pickDistractors(answer, pool, 1, rng)
      const isTrue = !wrong || rng() < 0.5
      return { ...base, shown: isTrue ? answer : wrong!, isTrue }
    }
    return base
  })
}

/**
 * Grades answers. For choice: the option text; for true/false: "true" | "false";
 * for written: free text. `lang` is the language of expected answers.
 */
export function gradeTest(
  questions: readonly TestQuestion[],
  answers: Readonly<Record<string, string>>,
  lang?: string,
  overrides: Readonly<Record<string, boolean>> = {},
): TestResult {
  const items = questions.map((q): TestResultItem => {
    if (!isAnswered(q, answers)) return { question: q, status: 'skipped' }
    const given = answers[q.id]!
    if (q.type === 'choice') {
      return { question: q, status: given === q.answer ? 'right' : 'wrong' }
    }
    if (q.type === 'truefalse') {
      return { question: q, status: given === String(q.isTrue) ? 'right' : 'wrong' }
    }
    if (overrides[q.id]) return { question: q, status: 'right' }
    const match = matchAnswer(given, q.answer, lang)
    return { question: q, status: match.verdict === 'correct' ? 'right' : match.verdict, match }
  })
  const correct = items.filter(({ status }) => status === 'right' || status === 'almost').length
  const total = items.length
  return { items, correct, total, percent: total ? Math.round((correct / total) * 100) : 0 }
}

export function isAnswered(q: TestQuestion, answers: Readonly<Record<string, string>>): boolean {
  const given = answers[q.id]
  return q.type === 'choice' ? given !== undefined : (given ?? '').trim() !== ''
}

export function nextUnanswered(
  questions: readonly TestQuestion[],
  answers: Readonly<Record<string, string>>,
  from: number,
): number | null {
  const i = questions.findIndex((q, j) => j > from && !isAnswered(q, answers))
  return i === -1 ? null : i
}
