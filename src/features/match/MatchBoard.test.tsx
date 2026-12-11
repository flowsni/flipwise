import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Deck } from '@/db'
import { MatchBoard } from './MatchBoard'
import { startRound } from './matchEngine'

const deck: Deck = {
  id: 'touch',
  title: 'Touch',
  termLang: 'en',
  defLang: 'ru',
  level: 'A1',
  createdAt: 0,
  updatedAt: 0,
}

afterEach(cleanup)

function pointer(target: HTMLElement, type: string) {
  fireEvent(
    target,
    new PointerEvent(type, {
      bubbles: true,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      clientX: 20,
      clientY: 20,
    }),
  )
}

it('paints feedback on touch down, releases it and selects only on click', () => {
  const pick = vi.fn()
  render(
    <MatchBoard
      deck={deck}
      round={startRound(
        [
          { cardId: 'one', side: 'term', text: 'one' },
          { cardId: 'one', side: 'definition', text: 'один' },
        ],
        0,
      )}
      onPick={pick}
    />,
  )
  const button = screen.getByRole('button', { name: 'one' })
  pointer(button, 'pointerdown')
  expect(button.classList.contains('border-line')).toBe(true)
  expect(button.classList.contains('motion-safe:scale-[0.97]')).toBe(true)
  expect(pick).not.toHaveBeenCalled()
  pointer(button, 'pointerup')
  expect(button.classList.contains('border-line')).toBe(false)
  fireEvent.click(button, { detail: 1 })
  expect(pick).toHaveBeenCalledExactlyOnceWith(0)

  pointer(button, 'pointerdown')
  pointer(button, 'pointercancel')
  expect(button.classList.contains('border-line')).toBe(false)
  expect(pick).toHaveBeenCalledTimes(1)

  pointer(button, 'pointerdown')
  pointer(button, 'pointerout')
  expect(button.classList.contains('border-line')).toBe(false)
  expect(pick).toHaveBeenCalledTimes(1)
  fireEvent.click(button, { detail: 0 })
  expect(pick).toHaveBeenCalledTimes(2)
})
