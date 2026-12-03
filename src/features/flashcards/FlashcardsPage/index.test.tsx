import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { t } from '@/i18n/ru'
import { getSetting, setSetting } from '@/lib'
import {
  cardLabel,
  renderDeck,
  sentences,
  settle,
  setupFlashcardTests,
  shownCard,
} from './testHarness'

setupFlashcardTests()

describe('FlashcardsPage', () => {
  it('"?scope=hard" studies the hard words without changing the remembered scope', async () => {
    setSetting('study.scope', 'all')
    await renderDeck({ query: '?scope=hard', hard: ['two'] })
    await screen.findByRole('button', { name: cardLabel('two') })
    expect(screen.getByText(t.scope.chip(t.scope.hard, 1))).toBeTruthy()
    expect(getSetting('study.scope', 'none')).toBe('all')
  })

  it('remembers a scope from "?scope=hard" only when the learner picks another one', async () => {
    setSetting('study.scope', 'unknown')
    await renderDeck({ query: '?scope=hard', hard: ['two'] })
    const chip = await screen.findByRole('button', {
      name: t.scope.change(t.scope.chip(t.scope.hard, 1)),
    })
    fireEvent.click(chip)
    const size = await screen.findByRole('radiogroup', { name: t.scope.size })
    fireEvent.click(within(size).getByRole('radio', { name: '10' }))
    expect(getSetting('study.scope', 'none')).toBe('unknown')

    const which = screen.getByRole('radiogroup', { name: t.scope.which })
    fireEvent.click(within(which).getByRole('radio', { name: /^Все/ }))
    await screen.findByText(t.scope.chip(t.scope.all, 3))
    expect(getSetting('study.scope', 'none')).toBe('all')
  })

  it('marks consecutive cards without flipping them, by button and by arrow key', async () => {
    await renderDeck()
    await screen.findByRole('button', { name: cardLabel('one') })
    using put = vi.spyOn(IDBObjectStore.prototype, 'put')

    fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
    await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    // Let the previous card finish its exit and unmount.
    await new Promise((r) => setTimeout(r, 300))

    fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
    await screen.findByRole('button', { name: cardLabel('three') }, { timeout: 3000 })
    await new Promise((r) => setTimeout(r, 300))

    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
    await screen.findByText(t.flash.doneTitle, undefined, { timeout: 3000 })

    await waitFor(async () => {
      const flashes = (await db.progress.toArray()).map((p) => p.flash).sort()
      expect(flashes).toEqual(['known', 'known', 'learning'])
    })
    await settle()
    // Each swipe writes its progress, then the round; the last one deletes the round instead.
    expect(put.mock.contexts.map((store) => (store as IDBObjectStore).name)).toEqual([
      'progress',
      'sessions',
      'progress',
      'sessions',
      'progress',
    ])
  })

  it('ignores a swipe still animating when the round restarts', async () => {
    await renderDeck()
    await screen.findByRole('button', { name: cardLabel('one') })
    fireEvent.click(screen.getByRole('button', { name: t.study.options }))
    const restart = await screen.findByRole('menuitem', { name: t.flash.restart })

    fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
    fireEvent.click(restart)
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: cardLabel('one') })).toHaveLength(1),
    )
    await settle()

    expect(shownCard().getAttribute('aria-label')).toBe(cardLabel('one'))
    expect(screen.getByText(t.study.progress(1, 3))).toBeTruthy()
    expect(await db.progress.count()).toBe(0)
  })

  describe('sentences', () => {
    it('shows the translation first, and the word of a card without sentences', async () => {
      setSetting('flash.content', 'sentences')
      await renderDeck({ examples: sentences })

      const front = await screen.findByRole('button', { name: cardLabel('У меня одна кошка') })
      expect(front.parentElement?.querySelector('mark')?.textContent).toBe('одна')
      expect(screen.getByText(t.study.progress(1, 3))).toBeTruthy()
      expect(screen.getByText(t.flash.sentencesPartial(2, 3))).toBeTruthy()
      expect(screen.queryByRole('button', { name: t.examples.button })).toBeNull()

      fireEvent.click(front)
      await screen.findByRole('button', { name: cardLabel('I have one cat') })

      fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
      // A translation without [[ ]] is shown as is.
      await screen.findByRole('button', { name: cardLabel('Лают две собаки') }, { timeout: 3000 })
      await settle()
      fireEvent.click(screen.getByRole('button', { name: t.flash.learning }))
      await screen.findByRole('button', { name: cardLabel('three') }, { timeout: 3000 })
      await settle()
      // Shown as a word, so its examples can be made from here (on the back).
      fireEvent.click(shownCard())
      await screen.findByRole('button', { name: t.examples.button })
      fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
      await screen.findByText(t.flash.doneTitle, undefined, { timeout: 3000 })

      await waitFor(async () => {
        const rows = await db.progress.toArray()
        const byTerm = new Map(
          await Promise.all(
            rows.map(async (p) => [(await db.cards.get(p.cardId))?.term, p.flash] as const),
          ),
        )
        expect(Object.fromEntries(byTerm)).toEqual({
          one: 'known',
          two: 'learning',
          three: 'known',
        })
      })
    })

    it('undo brings back the same sentence', async () => {
      setSetting('flash.content', 'sentences')
      await renderDeck({
        examples: {
          one: ['a', 'b', 'c', 'd', 'e'].map((x) => ({
            text: `[[one]] ${x}`,
            translation: `перевод ${x}`,
          })),
          two: sentences.two,
        },
      })
      await screen.findByRole('button', { name: /перевод/ })
      const before = shownCard().getAttribute('aria-label')

      fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
      await screen.findByRole('button', { name: cardLabel('Лают две собаки') }, { timeout: 3000 })
      await settle()
      fireEvent.click(screen.getByRole('button', { name: t.flash.undo }))
      await screen.findByRole('button', { name: before! }, { timeout: 3000 })
    })

    it('shows an empty state without examples and switches back to words', async () => {
      setSetting('flash.content', 'sentences')
      await renderDeck()

      await screen.findByText(t.flash.noSentencesTitle)
      fireEvent.click(screen.getByRole('button', { name: t.flash.generate }))
      // No AI key in tests: the sheet leads to the settings.
      expect(await screen.findByText(t.examples.noKey)).toBeTruthy()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByText(t.examples.noKey)).toBeNull())

      fireEvent.click(screen.getByRole('button', { name: t.flash.toWords }))
      await screen.findByRole('button', { name: cardLabel('one') })
    })

    it('switching between words and sentences keeps the round', async () => {
      await renderDeck({ examples: sentences })
      await screen.findByRole('button', { name: cardLabel('one') })
      fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
      await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
      await settle()

      fireEvent.click(screen.getByRole('radio', { name: t.flash.sentences }))
      await screen.findByRole('button', { name: cardLabel('Лают две собаки') })
      expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
      fireEvent.click(screen.getByRole('radio', { name: t.flash.words }))
      await screen.findByRole('button', { name: cardLabel('two') })
      expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
      expect(screen.getByRole('button', { name: t.flash.undo })).toBeTruthy()
      expect(await db.progress.count()).toBe(1)
    })

    it('switching the view of a flipped card shows the new front, not the answer', async () => {
      await renderDeck({ examples: sentences })
      fireEvent.click(await screen.findByRole('button', { name: cardLabel('one') }))
      await screen.findByRole('button', { name: cardLabel('один') })
      fireEvent.click(screen.getByRole('radio', { name: t.flash.sentences }))
      await screen.findByRole('button', { name: cardLabel('У меня одна кошка') })
      await settle()
      expect(shownCard().getAttribute('aria-label')).toBe(cardLabel('У меня одна кошка'))
    })

    it('counts sentences in the round, not the deck', async () => {
      setSetting('flash.content', 'sentences')
      await renderDeck({ examples: sentences, query: '?scope=hard', hard: ['three'] })
      await screen.findByText(t.flash.noSentencesTitle)
    })

    it('keys do not touch the round hidden behind the empty state', async () => {
      await renderDeck()
      await screen.findByRole('button', { name: cardLabel('one') })
      fireEvent.click(screen.getByRole('button', { name: t.flash.know }))
      await screen.findByRole('button', { name: cardLabel('two') }, { timeout: 3000 })
      await settle()
      fireEvent.click(screen.getByRole('radio', { name: t.flash.sentences }))
      await screen.findByText(t.flash.noSentencesTitle)

      fireEvent.keyDown(document.body, { key: 'Backspace' })
      fireEvent.keyDown(document.body, { key: 's' })
      await settle()
      const rows = await db.progress.toArray()
      expect(rows.map((p) => [p.flash, !!p.starred])).toEqual([['known', false]])
      fireEvent.click(screen.getByRole('button', { name: t.flash.toWords }))
      await screen.findByRole('button', { name: cardLabel('two') })
      expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    })

    it('is unavailable for monolingual decks', async () => {
      setSetting('flash.content', 'sentences')
      await renderDeck({ examples: sentences, defLang: 'en' })

      await screen.findByRole('button', { name: cardLabel('one') })
      expect(
        (screen.getByRole('radio', { name: t.flash.sentences }) as HTMLInputElement).disabled,
      ).toBe(true)
      expect(screen.getByText(t.flash.monolingual)).toBeTruthy()
    })
  })
})
