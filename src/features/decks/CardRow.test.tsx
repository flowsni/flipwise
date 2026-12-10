import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Card, Deck } from '@/db'
import { t } from '@/i18n/ru'
import { CardRow } from './CardRow'

const tts = vi.hoisted(() => ({
  speak: vi.fn((_t: string, _l: string, _onStart?: () => void) => new Promise<void>(() => {})),
  stopSpeaking: vi.fn(),
}))
vi.mock('@/features/tts/speak', () => ({ ...tts, ttsSupported: () => true }))

// See FlashcardsPage.test.tsx: run Motion's JS animations instead of happy-dom's native ones.
const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate
})
afterAll(() => {
  if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
})

const deck = { termLang: 'en', defLang: 'ru' } as Deck
const card = { id: 'c1', term: 'apple', definition: 'яблоко' } as Card
const withExamples = {
  ...card,
  examples: { items: [{ text: 'An apple.', translation: 'Яблоко.' }], model: 'm', createdAt: 0 },
} as Card

const renderRow = (c: Card, speakLang?: string) =>
  render(
    <MemoryRouter>
      <ul>
        <CardRow card={c} deck={deck} speakLang={speakLang} to={speakLang ? undefined : '/x'} />
      </ul>
    </MemoryRouter>,
  )
const term = () => screen.getByRole('button', { name: t.deck.speak('apple') })

describe('CardRow', () => {
  it('marks a card with examples in the link row only', () => {
    renderRow(withExamples)
    expect(screen.getByRole('img', { name: t.examples.has })).toBeTruthy()
    cleanup()
    renderRow(withExamples, 'en')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('shows no marker without examples', () => {
    renderRow(card)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('speaks the term on tap, and a second tap stops it', () => {
    renderRow(card, 'en')
    fireEvent.click(term())
    expect(tts.speak).toHaveBeenCalledWith('apple', 'en', expect.any(Function))
    expect(term().dataset.state).toBe('loading')
    act(() => tts.speak.mock.calls[0]![2]!())
    expect(term().dataset.state).toBe('playing')
    expect(term().className).not.toContain('animate-pulse')
    fireEvent.click(term())
    expect(tts.stopSpeaking).toHaveBeenCalledOnce()
  })

  it('pulses while loading', () => {
    renderRow(card, 'en')
    fireEvent.click(term())
    expect(term().className).toContain('motion-safe:animate-pulse')
  })

  it('does nothing on a tap on the definition', () => {
    renderRow(card, 'en')
    fireEvent.click(screen.getByText('яблоко'))
    expect(tts.speak).not.toHaveBeenCalled()
  })

  it('does not speak while text is selected', () => {
    renderRow(card, 'en')
    const range = document.createRange()
    range.selectNodeContents(term())
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    fireEvent.click(term())
    window.getSelection()?.removeAllRanges()
    expect(tts.speak).not.toHaveBeenCalled()
  })

  it('speaks from the keyboard', () => {
    renderRow(card, 'en')
    fireEvent.keyDown(term(), { key: 'Enter' })
    expect(tts.speak).toHaveBeenCalledOnce()
  })

  it('shows the press only after 80 ms and drops it on pointercancel', () => {
    vi.useFakeTimers()
    renderRow(card, 'en')
    fireEvent.pointerDown(term(), { clientX: 0, clientY: 0 })
    act(() => vi.advanceTimersByTime(60))
    expect(term().className).not.toContain('text-primary ')
    expect(term().className).toContain('text-ink ')
    act(() => vi.advanceTimersByTime(30))
    expect(term().className).not.toContain('text-ink ')
    fireEvent.pointerCancel(term())
    expect(term().className).toContain('text-ink ')
  })
})
