import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { SettingsProvider } from '@/app/SettingsContext'
import { type Card, createDeck, type Deck, db, getDeckCards } from '@/db'
import { ToastProvider } from '@/design'
import { t } from '@/i18n/ru'
import { ExamplesSheet } from './ExamplesSheet'

// See ExamplesSheet.test.tsx: run Motion's JS animations instead of happy-dom's native ones.
const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate
})
afterAll(() => {
  if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
})
afterEach(async () => {
  cleanup()
  await Promise.all([db.decks.clear(), db.cards.clear()])
})

function Host({ card, deck }: { card: Card; deck: Deck }) {
  const [shown, setShown] = useState<Card | null>(card)
  return <ExamplesSheet card={shown} deck={deck} onClose={() => setShown(null)} />
}

describe('ExamplesSheet settings detour', () => {
  it('hides for the settings and comes back after they close', async () => {
    const deckId = await createDeck({ title: 'D', termLang: 'en', defLang: 'ru', level: 'B1' }, [
      { term: 'word', definition: 'слово' },
    ])
    const card = (await getDeckCards(deckId))[0]!
    const deck = (await db.decks.get(deckId))!
    render(
      <ToastProvider>
        <SettingsProvider onDataReplaced={() => {}}>
          <Host card={card} deck={deck} />
        </SettingsProvider>
      </ToastProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: t.examples.openSettings }))
    await screen.findByRole('dialog', { name: t.settings.title })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'word' })).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: t.app.close }))
    await screen.findByRole('dialog', { name: 'word' }, { timeout: 3000 })
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.click(screen.getByRole('button', { name: t.app.close }))
    await waitFor(() => expect(document.body.style.overflow).toBe(''))
  })
})
