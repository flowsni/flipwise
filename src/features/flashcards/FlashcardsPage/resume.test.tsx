import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import { createDeck, db, saveSession } from '@/db'
import { ToastProvider } from '@/design'
import { t } from '@/i18n/ru'
import { getSetting, setSetting } from '@/lib'
import { FlashcardsPage } from '.'
import {
  cardLabel,
  know,
  open,
  renderDeck,
  savedRound,
  sentences,
  settle,
  setupFlashcardTests,
  words,
} from './testHarness'

setupFlashcardTests()

function Leave() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/')}>
      leave
    </button>
  )
}

describe('FlashcardsPage resume', () => {
  it('continues from the same card, and undo and the summary count both visits', async () => {
    const deckId = await createDeck(
      { title: 'Deck', termLang: 'en', defLang: 'ru', level: 'A1' },
      words,
    )
    const first = open(deckId)
    await screen.findByRole('button', { name: cardLabel('one') })
    await know('two')
    await know('three')
    first.unmount()

    open(deckId)
    await screen.findByRole('button', { name: cardLabel('three') })
    expect(screen.getByText(t.study.progress(3, 3))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: t.flash.undo }))
    await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
    await settle()
    await know('three')
    fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
    await screen.findByText(t.flash.knowCount(3), undefined, { timeout: 3000 })
  })

  it('"?fresh=1" starts over and «Отменить» brings the round back as it was', async () => {
    const deckId = await renderDeck({ examples: sentences, hard: ['one', 'two'] })
    await screen.findByRole('button', { name: cardLabel('one') })
    await know('two')
    const before = (await savedRound(deckId))?.state
    cleanup()

    setSetting('study.scope', 'hard')
    open(deckId, '?fresh=1')
    await screen.findByRole('button', { name: cardLabel('one') })
    expect(screen.getByText(t.study.progress(1, 2))).toBeTruthy()
    // The toast comes from an effect: one render after the card.
    expect(await screen.findByText(t.study.restarted)).toBeTruthy()
    await waitFor(async () => expect(await savedRound(deckId)).toBeUndefined())

    fireEvent.click(screen.getByRole('button', { name: t.app.undo }))
    await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    expect(screen.getByText(t.scope.chip(t.scope.all, 3))).toBeTruthy()
    await waitFor(async () => expect((await savedRound(deckId))?.state).toEqual(before))
  })

  it('«Отменить» still saves the round after the learner has left', async () => {
    const deckId = await createDeck(
      { title: 'Deck', termLang: 'en', defLang: 'ru', level: 'A1' },
      words,
    )
    const round = {
      version: 1,
      queue: (await db.cards.where({ deckId }).sortBy('position')).map((c) => c.id),
      index: 1,
      history: [{ cardId: 'x', index: 0, dir: 1, prev: 'new' }],
      picked: new Map(),
      content: 'words',
      selection: { scope: 'all', ids: [] },
    }
    await saveSession(deckId, 'flashcards', round)

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={[`/deck/${deckId}/flashcards?fresh=1`]}>
          <Leave />
          <Routes>
            <Route path="/" element={null} />
            <Route path="/deck/:deckId/flashcards" element={<FlashcardsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    )
    const undo = await screen.findByRole('button', { name: t.app.undo })
    fireEvent.click(screen.getByRole('button', { name: 'leave' }))
    fireEvent.click(undo)
    await waitFor(async () => expect((await savedRound(deckId))?.state).toEqual(round))
  })

  it('offers «Отменить» after a restart from the menu', async () => {
    const deckId = await renderDeck()
    await screen.findByRole('button', { name: cardLabel('one') })
    await know('two')
    fireEvent.click(screen.getByRole('button', { name: t.study.options }))
    fireEvent.click(await screen.findByRole('menuitem', { name: t.flash.restart }))
    await screen.findByRole('button', { name: cardLabel('one') }, { timeout: 3000 })
    await waitFor(async () => expect(await savedRound(deckId)).toBeUndefined())

    fireEvent.click(screen.getByRole('button', { name: t.app.undo }))
    await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
    await waitFor(async () => expect(await savedRound(deckId)).toBeDefined())
  })

  it('forgets the round at the summary', async () => {
    const deckId = await renderDeck({ cards: words.slice(0, 2) })
    await screen.findByRole('button', { name: cardLabel('one') })
    await know('two')
    expect(await savedRound(deckId)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
    await screen.findByText(t.flash.doneTitle, undefined, { timeout: 3000 })
    await waitFor(async () => expect(await savedRound(deckId)).toBeUndefined())
  })

  it('keeps the saved content over the setting, without changing the setting', async () => {
    setSetting('flash.content', 'sentences')
    const deckId = await renderDeck({ examples: sentences })
    await screen.findByRole('button', { name: cardLabel('У меня одна кошка') })
    await know('Лают две собаки')
    cleanup()

    setSetting('flash.content', 'words')
    open(deckId)
    await screen.findByRole('button', { name: cardLabel('Лают две собаки') })
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    expect(getSetting('flash.content', 'none')).toBe('words')
  })

  it('does not save a round where cards were only skipped', async () => {
    const deckId = await renderDeck()
    await screen.findByRole('button', { name: cardLabel('one') })
    await db.cards
      .where({ deckId })
      .filter((c) => c.term === 'one')
      .delete()
    await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    await settle()
    expect(await savedRound(deckId)).toBeUndefined()
  })
})

describe('FlashcardsPage resume after changes', () => {
  /** Swipes the first card, leaves the screen and returns the deck id. */
  async function leaveMidRound(options: Parameters<typeof renderDeck>[0], next: string) {
    const deckId = await renderDeck(options)
    await screen.findByRole('button', { name: new RegExp(`^${t.flash.flip}`) })
    await know(next)
    cleanup()
    return deckId
  }

  it('keeps the scope of the resumed round, and does not remember it', async () => {
    const examples = { ...sentences, three: [{ text: '[[three]]', translation: '[[три]]' }] }
    const options = { examples, hard: ['one', 'two'], query: '?scope=hard' }
    const deckId = await leaveMidRound(options, 'two')
    open(deckId)
    const chip = t.scope.chip(t.scope.hard, 2)
    fireEvent.click(await screen.findByRole('button', { name: t.scope.change(chip) }))
    const size = await screen.findByRole('radiogroup', { name: t.scope.size })
    fireEvent.click(within(size).getByRole('radio', { name: '10' }))
    fireEvent.click(screen.getByRole('button', { name: t.flash.restart }))
    expect(getSetting('study.scope', 'none')).toBe('all')
    await waitFor(() => expect(screen.queryByRole('radiogroup', { name: t.scope.size })).toBeNull())
    fireEvent.click(screen.getByRole('radio', { name: t.flash.sentences }))
    await screen.findByRole('button', { name: cardLabel('У меня одна кошка') }, { timeout: 3000 })
    expect(screen.getByText(chip)).toBeTruthy()
  })

  it('drops deleted cards from the selection', async () => {
    const deckId = await leaveMidRound({}, 'two')
    await db.cards
      .where({ deckId })
      .filter((c) => c.term === 'one')
      .delete()
    open(deckId)
    await screen.findByText(t.scope.chip(t.scope.all, 2))
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
  })

  it('keeps the round when every sentence is gone, and continues it in words', async () => {
    setSetting('flash.content', 'sentences')
    const deckId = await leaveMidRound({ examples: sentences }, 'Лают две собаки')
    await db.cards.where({ deckId }).modify((c) => {
      delete c.examples
    })
    open(deckId)
    fireEvent.click(await screen.findByRole('button', { name: t.flash.toWords }))
    await screen.findByRole('button', { name: cardLabel('two') })
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
  })
})
