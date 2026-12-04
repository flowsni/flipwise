import { cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { t } from '@/i18n/ru'
import { ImportSheet } from './ImportSheet'

// See FlashcardsPage.test.tsx: run Motion's JS animations instead of happy-dom's native ones.
const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate
})
afterAll(() => {
  if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
})
afterEach(cleanup)

const TEXT = 'a\tА\nb\tБ\nc\tВ'

function open(room?: number) {
  render(<ImportSheet open onClose={() => {}} onImport={() => {}} initialText={TEXT} room={room} />)
}

describe('ImportSheet room', () => {
  it('imports everything when there is no limit', () => {
    open()
    expect(screen.getByRole('button', { name: t.import.submit(3) })).toBeTruthy()
  })

  it('imports only what fits and says so', () => {
    open(2)
    expect(screen.getByRole('button', { name: t.import.submit(2) })).toBeTruthy()
    expect(screen.getByText(t.import.trimmed(2))).toBeTruthy()
  })

  it('refuses to import into a full deck', () => {
    open(0)
    const button = screen.getByRole('button', { name: t.import.submitEmpty }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(screen.getByText(t.import.full)).toBeTruthy()
  })

  it('does not blame the separators when every card is a skipped duplicate', () => {
    render(
      <ImportSheet
        open
        onClose={() => {}}
        onImport={() => {}}
        initialText={TEXT}
        existingTerms={['a', 'b', 'c']}
      />,
    )
    expect(screen.getByRole('button', { name: t.import.submitEmpty })).toBeTruthy()
    expect(screen.queryByText(t.import.nothing)).toBeNull()
  })
})

it('shows skipped lines above the cards', () => {
  render(
    <ImportSheet open onClose={() => {}} onImport={() => {}} initialText={'a\tА\nno separator'} />,
  )
  const row = screen.getByText('no separator').closest('tr')!
  expect(row.textContent).toContain(t.import.skippedRow)
  expect(row.compareDocumentPosition(screen.getByText('a').closest('tr')!)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
})
