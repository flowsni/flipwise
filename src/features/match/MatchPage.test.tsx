import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { createDeck, db, getMatchBest } from '@/db'
import { ToastProvider } from '@/design'
import { t } from '@/i18n/ru'
import { MatchPage } from './MatchPage'

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await db.transaction('rw', db.decks, db.cards, db.matchRecords, async () => {
    await db.decks.clear()
    await db.cards.clear()
    await db.matchRecords.clear()
  })
})

function openMatch(deckId: string) {
  return render(
    <MemoryRouter initialEntries={[`/deck/${deckId}/match`]}>
      <ToastProvider>
        <Routes>
          <Route path="/deck/:deckId/match" element={<MatchPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  )
}

const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

it('plays a real deck, adds one penalty, persists the finish and keeps the best after replay and remount', async () => {
  const deckId = await createDeck(
    { title: 'Match integration', termLang: 'en', defLang: 'ru', level: 'A1' },
    [
      { term: 'cat', definition: 'кошка' },
      { term: 'dog', definition: 'собака' },
    ],
  )
  let now = 100_000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  const view = openMatch(deckId)
  fireEvent.click(await screen.findByRole('button', { name: t.scope.start }))
  expect(screen.getByRole('timer').textContent).toBe(t.match.seconds(0))
  expect(await getMatchBest(deckId, 2)).toBeUndefined()

  pick('cat')
  pick('собака')
  expect(screen.getByText(t.match.penalty)).toBeTruthy()
  await waitFor(() => expect(screen.getByRole('timer').textContent).toBe(t.match.seconds(1000)))
  pick('cat')
  expect(screen.queryByText(t.match.penalty)).toBeNull()
  expect(screen.getByRole('timer').textContent).toBe(t.match.seconds(1000))
  pick('кошка')
  pick('dog')
  now += 5000
  pick('собака')

  const title = await screen.findByRole('heading', { name: t.match.finished })
  expect(document.activeElement).toBe(title)
  expect(screen.getByText(`${t.match.errors} · 1`)).toBeTruthy()
  await waitFor(async () => expect(await getMatchBest(deckId, 2)).toBe(6000))
  await screen.findByText(t.match.best, { exact: false })

  pick(t.match.again)
  expect(screen.getByRole('timer').textContent).toBe(t.match.seconds(0))
  expect(screen.queryByText(t.match.penalty)).toBeNull()
  expect(
    screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-pressed')),
  ).toHaveLength(4)
  pick('cat')
  pick('кошка')
  pick('dog')
  now += 10_000
  pick('собака')
  await screen.findByRole('heading', { name: t.match.finished })
  await waitFor(() => expect(screen.getByText(t.match.seconds(6000))).toBeTruthy())
  expect(await getMatchBest(deckId, 2)).toBe(6000)

  view.unmount()
  openMatch(deckId)
  await screen.findByRole('button', { name: t.scope.start })
  await screen.findByText(t.match.seconds(6000))
  expect(screen.queryByRole('timer')).toBeNull()
  expect(await db.matchRecords.count()).toBe(1)
})
