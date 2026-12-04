import { describe, expect, it } from 'vitest'
import type { LearnCard } from '@/features/study/cards'
import { seededRng } from '@/lib'
import {
  defaultQuestionCount,
  generateTest,
  gradeTest,
  nextUnanswered,
  type TestQuestion,
} from './testGenerator'

const cards: LearnCard[] = Array.from({ length: 8 }, (_, i) => ({
  id: `c${i}`,
  term: `term${i}`,
  definition: `def ${i}`,
}))

describe('generateTest', () => {
  it('defaults to min(20, n) questions', () => {
    expect(defaultQuestionCount(8)).toBe(8)
    expect(defaultQuestionCount(50)).toBe(20)
  })

  it('creates the requested number of unique-card questions with mixed types', () => {
    const qs = generateTest(
      cards,
      { count: 6, types: ['choice', 'truefalse', 'written'], answerWith: 'definition' },
      seededRng(1),
    )
    expect(qs).toHaveLength(6)
    expect(new Set(qs.map((q) => q.cardId)).size).toBe(6)
    expect(qs.filter((q) => q.type === 'choice')).toHaveLength(2)
    expect(qs.filter((q) => q.type === 'truefalse')).toHaveLength(2)
    expect(qs.filter((q) => q.type === 'written')).toHaveLength(2)
  })

  it('builds valid choice and true/false questions', () => {
    const qs = generateTest(
      cards,
      { count: 8, types: ['choice', 'truefalse'], answerWith: 'term' },
      seededRng(2),
    )
    for (const q of qs) {
      const card = cards.find((c) => c.id === q.cardId)!
      expect(q.prompt).toBe(card.definition)
      expect(q.answer).toBe(card.term)
      if (q.type === 'choice') {
        expect(q.options).toContain(q.answer)
        expect(new Set(q.options).size).toBe(q.options!.length)
      } else {
        expect(q.isTrue).toBe(q.shown === q.answer)
      }
    }
  })

  it('caps the count at the deck size', () => {
    expect(generateTest(cards, { count: 99, types: ['written'], answerWith: 'term' })).toHaveLength(
      8,
    )
  })
})

describe('gradeTest', () => {
  it('grades every question type', () => {
    const qs = generateTest(
      cards.slice(0, 3),
      { count: 3, types: ['choice', 'truefalse', 'written'], answerWith: 'definition' },
      seededRng(3),
    )
    const answers: Record<string, string> = {}
    for (const q of qs) {
      if (q.type === 'choice') answers[q.id] = q.answer
      if (q.type === 'truefalse') answers[q.id] = q.isTrue ? 'false' : 'true'
      if (q.type === 'written') answers[q.id] = `${q.answer}`
    }
    const r = gradeTest(qs, answers)
    expect(r.total).toBe(3)
    expect(r.correct).toBe(2)
    expect(r.percent).toBe(67)
  })

  it('skips missing answers of every type and accepts a selected false answer', () => {
    const qs = generateTest(
      cards,
      { count: 3, types: ['choice', 'truefalse', 'written'], answerWith: 'term' },
      seededRng(4),
    )
    const skipped = gradeTest(qs, {})
    expect(skipped).toMatchObject({ correct: 0, total: 3, percent: 0 })
    expect(skipped.items.map((item) => item.status)).toEqual(qs.map(() => 'skipped'))

    const choice = qs.find((q) => q.type === 'choice')!
    const written = qs.find((q) => q.type === 'written')!
    const binary = qs.find((q) => q.type === 'truefalse')!
    expect(gradeTest([written], { [written.id]: '' }).items[0]?.status).toBe('skipped')
    const partial = gradeTest(
      [choice, { ...binary, isTrue: false }, written],
      { [binary.id]: 'false', [written.id]: ' \t ' },
      undefined,
      { [written.id]: true },
    )
    expect(partial).toMatchObject({ correct: 1, total: 3, percent: 33 })
    expect(partial.items.map((item) => item.status)).toEqual(['skipped', 'right', 'skipped'])
  })

  it('distinguishes selecting a blank option from leaving it unanswered', () => {
    const q: TestQuestion = {
      id: 'q0',
      cardId: 'c0',
      type: 'choice',
      prompt: 'house',
      answer: '',
      options: ['дом', ''],
    }
    expect(gradeTest([q], {}).items[0]?.status).toBe('skipped')
    expect(gradeTest([q], { q0: '' }).items[0]?.status).toBe('right')
  })

  it('keeps typo details and accepts a manual correction for a wrong written answer', () => {
    const q: TestQuestion = {
      id: 'q0',
      cardId: 'c0',
      type: 'written',
      prompt: 'дом',
      answer: 'house',
    }
    expect(gradeTest([q], { q0: 'hosue' })).toMatchObject({
      correct: 1,
      items: [{ status: 'almost', match: { matched: 'house' } }],
    })
    expect(gradeTest([q], { q0: 'dog' }).items[0]?.status).toBe('wrong')
    expect(gradeTest([q], { q0: 'dog' }, undefined, { q0: true })).toMatchObject({
      correct: 1,
      items: [{ status: 'right' }],
    })
  })
})

describe('retaking mistakes', () => {
  it('asks only the given cards but keeps distractors from the whole deck', () => {
    const qs = generateTest(
      cards,
      { count: 1, types: ['choice'], answerWith: 'definition' },
      seededRng(5),
      ['c3'],
    )
    expect(qs).toHaveLength(1)
    expect(qs[0]!.cardId).toBe('c3')
    expect(qs[0]!.options).toHaveLength(4)
  })
})

describe('nextUnanswered', () => {
  const qs: TestQuestion[] = [
    { id: 'a', cardId: 'a', type: 'choice', prompt: 'a', answer: '', options: ['', 'x'] },
    { id: 'b', cardId: 'b', type: 'written', prompt: 'b', answer: 'b' },
    { id: 'c', cardId: 'c', type: 'truefalse', prompt: 'c', answer: 'c', shown: 'c', isTrue: true },
  ]

  it('returns the next question on the first pass', () => {
    expect(nextUnanswered(qs, {}, 0)).toBe(1)
    expect(nextUnanswered(qs, {}, -1)).toBe(0)
  })

  it('skips answered questions and returns null when nothing is left ahead', () => {
    expect(nextUnanswered(qs, { b: 'x' }, 0)).toBe(2)
    expect(nextUnanswered(qs, {}, 2)).toBeNull()
    expect(nextUnanswered(qs, { b: '  ' }, 0)).toBe(1)
  })

  it('counts a picked blank option as answered', () => {
    expect(nextUnanswered(qs, { a: '' }, -1)).toBe(1)
  })
})
