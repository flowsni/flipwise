import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { createDeck, db, type ExampleItem } from '@/db'
import { ToastProvider } from '@/design'
import { t } from '@/i18n/ru'
import { setSetting } from '@/lib'
import { FlashcardsPage } from '.'

/** Per-file hooks every FlashcardsPage test needs. */
export function setupFlashcardTests() {
  // happy-dom's Animation.cancel() rejects `finished` without marking it handled (browsers do, per
  // the Web Animations spec), so Motion stopping a native animation shows up as an unhandled
  // rejection. Without Element.prototype.animate, Motion animates in JS and never hits it.
  const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
  beforeAll(() => {
    delete (Element.prototype as Partial<Element>).animate
  })
  afterAll(() => {
    if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
  })

  afterEach(async () => {
    // No auto-cleanup without Vitest globals: a left-over screen would keep its toast around.
    cleanup()
    setSetting('flash.content', 'words')
    setSetting('study.limit', 0)
    setSetting('study.scope', 'all')
    await Promise.all([
      db.decks.clear(),
      db.cards.clear(),
      db.progress.clear(),
      db.sessions.clear(),
    ])
  })
}

export const words = [
  { term: 'one', definition: 'один' },
  { term: 'two', definition: 'два' },
  { term: 'three', definition: 'три' },
]

export async function renderDeck(
  options: {
    examples?: Record<string, ExampleItem[]>
    defLang?: string
    cards?: { term: string; definition: string }[]
    query?: string
    hard?: string[]
  } = {},
) {
  const deckId = await createDeck(
    { title: 'Deck', termLang: 'en', defLang: options.defLang ?? 'ru', level: 'A1' },
    options.cards ?? words,
  )
  for (const card of await db.cards.where({ deckId }).toArray()) {
    const items = options.examples?.[card.term]
    if (items) {
      await db.cards.update(card.id, {
        examples: { items, provider: 'anthropic', model: 'test', createdAt: 1 },
      })
    }
    if (options.hard?.includes(card.term)) {
      await db.progress.put({
        cardId: card.id,
        deckId,
        flash: 'learning',
        learnStage: 0,
        correct: 0,
        wrong: 3,
        lastSeenAt: 1,
      })
    }
  }
  open(deckId, options.query)
  return deckId
}

export function open(deckId: string, query = '') {
  return render(
    <StrictMode>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/deck/${deckId}/flashcards${query}`]}>
          <Routes>
            <Route path="/deck/:deckId/flashcards" element={<FlashcardsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </StrictMode>,
  )
}

/** Swipes the shown card as known and waits for the next one to settle. */
export async function know(nextTerm: string) {
  fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
  await screen.findByRole('button', { name: cardLabel(nextTerm) }, { timeout: 3000 })
  await settle()
}

export const savedRound = (deckId: string) => db.sessions.get(`${deckId}:flashcards`)

export const cardLabel = (term: string) => `${t.flash.flip}. ${term}`
export const settle = () => new Promise((r) => setTimeout(r, 300))
export const shownCard = () =>
  screen.getByRole('button', { name: new RegExp(`^${t.flash.flip}\\. `) })

export const sentences = {
  one: [{ text: 'I have [[one]] cat', translation: 'У меня [[одна]] кошка' }],
  two: [{ text: '[[Two]] dogs bark', translation: 'Лают две собаки' }],
}
