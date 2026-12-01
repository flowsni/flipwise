import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { createDeck, db, getDeckCards } from '@/db'
import { ToastProvider } from '@/design'
import { t } from '@/i18n/ru'
import { MAX_CARDS } from '@/lib'
import { DeckEditor } from '.'

// See FlashcardsPage.test.tsx: run Motion's JS animations instead of happy-dom's native ones.
const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate
})
afterAll(() => {
  if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
})

afterEach(async () => {
  cleanup()
  await Promise.all([db.decks.clear(), db.cards.clear(), db.progress.clear()])
})

const WORDS: [string, string][] = [
  ['apple', 'яблоко'],
  ['banana', 'банан'],
  ['cherry', 'вишня'],
  ['date', 'финик'],
  ['elder', 'бузина'],
  ['fig', 'инжир'],
  ['grape', 'виноград'],
  ['honey', 'мёд'],
  ['iris', 'ирис'],
  ['jam', 'варенье'],
  ['kiwi', 'киви'],
  ['lemon', 'лимон'],
]

const routes = [
  { path: '/new', element: <DeckEditor /> },
  { path: '/deck/:deckId/edit', element: <DeckEditor /> },
  { path: '/deck/:deckId', element: <p>deck page</p> },
]

// useBlocker needs a data router.
function renderAt(entries: string[], index = entries.length - 1) {
  const router = createMemoryRouter(routes, { initialEntries: entries, initialIndex: index })
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  )
  return router
}

async function renderEditor() {
  const deckId = await createDeck(
    { title: 'Fruit', termLang: 'en', defLang: 'ru', level: 'B1' },
    WORDS.map(([term, definition]) => ({ term, definition })),
  )
  renderAt([`/deck/${deckId}/edit`])
  await screen.findByLabelText(`${t.editor.term} 1`)
  return deckId
}

const filter = () => screen.getByLabelText(t.editor.filterPlaceholder) as HTMLInputElement
const row = (term: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-row]')].find(
    (el) => el.querySelector('input')!.value === term,
  )!
const visibleTerms = () =>
  [...document.querySelectorAll<HTMLElement>('[data-row]')]
    .filter((el) => !el.hidden)
    .map((el) => el.querySelector('input')!.value)

describe('DeckEditor filter', () => {
  it('is shown from 10 cards and hides non-matching rows without unmounting them', async () => {
    await renderEditor()
    fireEvent.change(filter(), { target: { value: 'мёд' } })
    expect(visibleTerms()).toEqual(['honey'])
    // still mounted
    expect(document.querySelectorAll('[data-row]')).toHaveLength(WORDS.length)
    expect(screen.getByText(t.editor.filterFound(1))).toBeTruthy()
    // drag handles are hidden while filtering
    expect(screen.queryByLabelText(new RegExp(t.editor.dragRow))).toBeNull()
  })

  it('searches by translation, ignoring case and ё/е', async () => {
    await renderEditor()
    fireEvent.change(filter(), { target: { value: 'МЕД' } })
    expect(visibleTerms()).toEqual(['honey'])
  })

  it('shows an empty-result message', async () => {
    await renderEditor()
    fireEvent.change(filter(), { target: { value: 'zzz' } })
    expect(visibleTerms()).toEqual([])
    expect(screen.getByText(t.editor.filterEmpty('zzz'))).toBeTruthy()
  })

  it('keeps an edited row visible even if it no longer matches', async () => {
    await renderEditor()
    fireEvent.change(filter(), { target: { value: 'apple' } })
    const input = within(row('apple')).getByLabelText(`${t.editor.term} 1`)
    fireEvent.change(input, { target: { value: 'pineapple' } })
    expect(visibleTerms()).toEqual(['pineapple'])
    fireEvent.change(input, { target: { value: 'orange' } })
    expect(visibleTerms()).toEqual(['orange'])
  })

  it('does not submit the form on Enter in the filter, and Escape clears it', async () => {
    const deckId = await renderEditor()
    fireEvent.change(filter(), { target: { value: 'apple' } })
    const prevented = !fireEvent.keyDown(filter(), { key: 'Enter' })
    expect(prevented).toBe(true)
    expect(screen.queryByText('deck page')).toBeNull()
    expect(await getDeckCards(deckId)).toHaveLength(WORDS.length)
    fireEvent.keyDown(filter(), { key: 'Escape' })
    expect(filter().value).toBe('')
    expect(visibleTerms()).toHaveLength(WORDS.length)
  })

  it('«Добавить карточку» resets the filter', async () => {
    await renderEditor()
    fireEvent.change(filter(), { target: { value: 'apple' } })
    expect(visibleTerms()).toEqual(['apple'])
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.editor.addRow) }))
    expect(filter().value).toBe('')
    expect(visibleTerms()).toHaveLength(WORDS.length + 1)
  })

  it('updates the match count and the empty message when matches are deleted', async () => {
    await renderEditor()
    fireEvent.change(filter(), { target: { value: 'a' } }) // many matches
    const before = visibleTerms().length
    expect(screen.getByText(t.editor.filterFound(before))).toBeTruthy()
    const firstShown = document.querySelector<HTMLElement>('[data-row]:not([hidden])')!
    fireEvent.click(within(firstShown).getByLabelText(new RegExp(t.editor.removeRow)))
    await waitFor(() => expect(screen.getByText(t.editor.filterFound(before - 1))).toBeTruthy())

    fireEvent.change(filter(), { target: { value: 'kiwi' } })
    fireEvent.click(within(row('kiwi')).getByLabelText(new RegExp(t.editor.removeRow)))
    await waitFor(() => expect(screen.getByText(t.editor.filterEmpty('kiwi'))).toBeTruthy())
  })

  it('Enter in the last visible row adds a card instead of saving the deck', async () => {
    const deckId = await renderEditor()
    fireEvent.change(filter(), { target: { value: 'apple' } }) // not the deck's last row
    const def = within(row('apple')).getByLabelText(new RegExp(t.editor.definition))
    const notPrevented = fireEvent.keyDown(def, { key: 'Enter' })
    expect(notPrevented).toBe(false)
    expect(filter().value).toBe('')
    expect(visibleTerms()).toHaveLength(WORDS.length + 1)
    expect(screen.queryByText('deck page')).toBeNull()
    expect(await getDeckCards(deckId)).toHaveLength(WORDS.length)
  })

  it('saves all cards in their original order while filtered', async () => {
    const deckId = await renderEditor()
    fireEvent.change(filter(), { target: { value: 'kiwi' } })
    fireEvent.change(within(row('kiwi')).getByLabelText(`${t.editor.definition} 11`), {
      target: { value: 'киви (фрукт)' },
    })
    fireEvent.click(screen.getByRole('button', { name: t.editor.save }))
    await waitFor(() => expect(screen.getByText('deck page')).toBeTruthy())
    const cards = await getDeckCards(deckId)
    expect(cards.map((c) => c.term)).toEqual(WORDS.map(([term]) => term))
    expect(cards[10]!.definition).toBe('киви (фрукт)')
  })

  it('is not shown for small decks', async () => {
    const deckId = await createDeck(
      { title: 'Small', termLang: 'en', defLang: 'ru', level: 'B1' },
      WORDS.slice(0, 3).map(([term, definition]) => ({ term, definition })),
    )
    renderAt([`/deck/${deckId}/edit`])
    await screen.findByLabelText(`${t.editor.term} 1`)
    expect(screen.queryByLabelText(t.editor.filterPlaceholder)).toBeNull()
  })
})

describe('saving an existing deck', () => {
  it('keeps the card ids and their progress', async () => {
    const deckId = await renderEditor()
    const before = await getDeckCards(deckId)
    await db.progress.bulkPut(
      before.map((c) => ({
        cardId: c.id,
        deckId,
        flash: 'known' as const,
        learnStage: 1 as const,
        correct: 2,
        wrong: 1,
        lastSeenAt: 1,
        starred: c.term === 'apple',
      })),
    )

    fireEvent.change(screen.getByLabelText(t.editor.title), { target: { value: 'Fruit 2' } })
    fireEvent.change(screen.getByLabelText(`${t.editor.term} 1`), { target: { value: 'apples' } })
    fireEvent.click(screen.getByRole('button', { name: t.editor.save }))
    await waitFor(() => expect(screen.getByText('deck page')).toBeTruthy())

    const after = await getDeckCards(deckId)
    expect(after.map((c) => c.id)).toEqual(before.map((c) => c.id))
    expect(after[0]!.term).toBe('apples')
    expect(await db.progress.count()).toBe(before.length)
    expect((await db.progress.get(before[0]!.id))?.starred).toBe(true)
    expect((await db.decks.get(deckId))?.title).toBe('Fruit 2')
  })
})

describe('Enter key', () => {
  it('moves term → definition → next term and never saves the deck', async () => {
    const deckId = await renderEditor()
    const term1 = screen.getByLabelText(`${t.editor.term} 1`)
    const def1 = screen.getByLabelText(`${t.editor.definition} 1`)
    term1.focus()
    expect(fireEvent.keyDown(term1, { key: 'Enter' })).toBe(false)
    expect(document.activeElement).toBe(def1)
    expect(fireEvent.keyDown(def1, { key: 'Enter' })).toBe(false)
    expect(document.activeElement).toBe(screen.getByLabelText(`${t.editor.term} 2`))
    expect(screen.queryByText('deck page')).toBeNull()
    expect(await getDeckCards(deckId)).toHaveLength(WORDS.length)
  })

  it('title → description, where Enter is a line break', async () => {
    await renderEditor()
    const title = screen.getByLabelText(t.editor.title)
    fireEvent.keyDown(title, { key: 'Enter' })
    const description = screen.getByLabelText(t.editor.description)
    expect(document.activeElement).toBe(description)
    expect(fireEvent.keyDown(description, { key: 'Enter' })).toBe(true)
    expect(document.activeElement).toBe(description)
  })
})

describe('card limit', () => {
  it('disables adding rows once the deck has MAX_CARDS', async () => {
    const deckId = await createDeck(
      { title: 'Big', termLang: 'en', defLang: 'ru', level: 'B1' },
      Array.from({ length: MAX_CARDS }, (_, i) => ({ term: `w${i}`, definition: `п${i}` })),
    )
    renderAt([`/deck/${deckId}/edit`])
    const add = await screen.findByRole('button', { name: t.editor.rowsFull })
    expect((add as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('leaving the editor', () => {
  it('opens the unsaved sheet on system back and stays on the edit route', async () => {
    const deckId = await createDeck(
      { title: 'Fruit', termLang: 'en', defLang: 'ru', level: 'B1' },
      [{ term: 'apple', definition: 'яблоко' }],
    )
    const router = renderAt([`/deck/${deckId}`, `/deck/${deckId}/edit`])
    fireEvent.change(await screen.findByLabelText(`${t.editor.term} 1`), {
      target: { value: 'apples' },
    })
    await router.navigate(-1)
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(router.state.location.pathname).toBe(`/deck/${deckId}/edit`)

    fireEvent.click(screen.getByRole('button', { name: t.editor.leaveWithoutSaving }))
    await waitFor(() => expect(screen.getByText('deck page')).toBeTruthy())
  })

  it('«Сохранить и выйти» saves and leaves without being blocked again', async () => {
    const deckId = await createDeck(
      { title: 'Fruit', termLang: 'en', defLang: 'ru', level: 'B1' },
      [{ term: 'apple', definition: 'яблоко' }],
    )
    const router = renderAt([`/deck/${deckId}`, `/deck/${deckId}/edit`])
    fireEvent.change(await screen.findByLabelText(`${t.editor.term} 1`), {
      target: { value: 'apples' },
    })
    await router.navigate(-1)
    fireEvent.click(await screen.findByRole('button', { name: t.editor.saveAndLeave }))
    await waitFor(() => expect(screen.getByText('deck page')).toBeTruthy())
    expect((await getDeckCards(deckId))[0]!.term).toBe('apples')
  })

  it('«Сохранить и выйти» on a new deck creates it and opens its page', async () => {
    const router = renderAt(['/', '/new'])
    fireEvent.change(await screen.findByLabelText(t.editor.title), { target: { value: 'Fresh' } })
    await router.navigate(-1)
    fireEvent.click(await screen.findByRole('button', { name: t.editor.saveAndLeave }))
    await waitFor(() => expect(screen.getByText('deck page')).toBeTruthy())
    expect((await db.decks.toArray()).map((d) => d.title)).toEqual(['Fresh'])
  })

  it('does not block back without edits', async () => {
    const deckId = await createDeck(
      { title: 'Fruit', termLang: 'en', defLang: 'ru', level: 'B1' },
      [{ term: 'apple', definition: 'яблоко' }],
    )
    const router = renderAt([`/deck/${deckId}`, `/deck/${deckId}/edit`])
    await screen.findByLabelText(`${t.editor.term} 1`)
    await router.navigate(-1)
    await waitFor(() => expect(screen.getByText('deck page')).toBeTruthy())
  })

  it('loads a multiline definition as single-spaced text', async () => {
    const deckId = await createDeck(
      { title: 'Fruit', termLang: 'en', defLang: 'ru', level: 'B1' },
      [{ term: 'apple', definition: 'a\nb' }],
    )
    renderAt([`/deck/${deckId}/edit`])
    const input = (await screen.findByLabelText(`${t.editor.definition} 1`)) as HTMLInputElement
    expect(input.value).toBe('a b')
  })
})
