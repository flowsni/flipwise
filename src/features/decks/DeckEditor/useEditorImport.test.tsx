import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createDeck, db } from '@/db'
import { ToastProvider } from '@/design'
import { t } from '@/i18n/ru'
import { DeckEditor } from '.'

// See FlashcardsPage.test.tsx: run Motion's JS animations instead of happy-dom's native ones.
const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate
})
afterAll(() => {
  if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
})

const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
afterEach(async () => {
  cleanup()
  scroll.mockClear()
  await Promise.all([db.decks.clear(), db.cards.clear()])
})

function renderAt(entry: string | { pathname: string; state: unknown }) {
  const router = createMemoryRouter(
    [
      { path: '/new', element: <DeckEditor /> },
      { path: '/deck/:deckId/edit', element: <DeckEditor /> },
    ],
    { initialEntries: [entry] },
  )
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  )
}

async function importText(text: string) {
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: text } })
  fireEvent.click(within(dialog).getByRole('button', { name: /^Импортировать/ }))
}

const row = (term: string) =>
  [...document.querySelectorAll('[data-row]')].find(
    (el) => el.querySelector('input')?.value === term,
  )
const centered = () =>
  scroll.mock.calls.filter(
    ([arg]) => (arg as ScrollIntoViewOptions | undefined)?.block === 'center',
  )

it('scrolls to the first new row of a deck that has rows', async () => {
  const id = await createDeck({ title: 'D', termLang: 'en', defLang: 'ru', level: 'B1' }, [
    { term: 'apple', definition: 'яблоко' },
  ])
  renderAt(`/deck/${id}/edit`)
  fireEvent.click(await screen.findByRole('button', { name: t.import.title }))
  await importText('zebra\tзебра')
  await waitFor(() => expect(centered()).toHaveLength(1))
  expect(scroll.mock.contexts.at(-1)).toBe(row('zebra'))
})

it('opens from the empty home and keeps a new deck at its title', async () => {
  renderAt({ pathname: '/new', state: { import: true } })
  await importText('zebra\tзебра')
  await waitFor(() => expect(row('zebra')).toBeTruthy())
  expect(centered()).toHaveLength(0)
})
