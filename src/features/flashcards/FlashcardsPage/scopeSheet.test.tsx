import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { t } from '@/i18n/ru'
import { getSetting, setSetting } from '@/lib'
import { cardLabel, know, renderDeck, setupFlashcardTests } from './testHarness'

setupFlashcardTests()

async function pick(group: string, option: string | RegExp) {
  const radios = await screen.findByRole('radiogroup', { name: group })
  fireEvent.click(within(radios).getByRole('radio', { name: option }))
}

const apply = () => fireEvent.click(screen.getByRole('button', { name: t.flash.restart }))

const sheetClosed = () =>
  waitFor(() => expect(screen.queryByRole('radiogroup', { name: t.scope.size })).toBeNull())

describe('FlashcardsPage scope sheet', () => {
  it('remembers a scope from "?scope=hard" only when the learner picks another one', async () => {
    setSetting('study.scope', 'unknown')
    await renderDeck({ query: '?scope=hard', hard: ['two'] })
    const chip = await screen.findByRole('button', {
      name: t.scope.change(t.scope.chip(t.scope.hard, 1)),
    })
    fireEvent.click(chip)
    await pick(t.scope.size, '10')
    apply()
    expect(getSetting('study.scope', 'none')).toBe('unknown')
    await sheetClosed()

    fireEvent.click(chip)
    await pick(t.scope.which, new RegExp(`^${t.scope.all}`))
    apply()
    await screen.findByText(t.scope.chip(t.scope.all, 3))
    expect(getSetting('study.scope', 'none')).toBe('all')
  })

  it('changing only the size keeps a remembered scope the round fell back from', async () => {
    setSetting('study.scope', 'starred')
    await renderDeck()
    const all = t.scope.change(t.scope.chip(t.scope.all, 3))
    fireEvent.click(await screen.findByRole('button', { name: all }))
    await pick(t.scope.size, '10')
    apply()
    expect(getSetting('study.limit', -1)).toBe(10)
    expect(getSetting('study.scope', 'none')).toBe('starred')
  })

  /** One card answered, then the scope sheet is opened from the chip. */
  async function openSheetMidRound() {
    await renderDeck({ hard: ['two'] })
    await screen.findByRole('button', { name: cardLabel('one') })
    await know('two')
    const chip = t.scope.change(t.scope.chip(t.scope.all, 3))
    fireEvent.click(screen.getByRole('button', { name: chip }))
  }

  it('leaves the round alone until the scope sheet button applies a change', async () => {
    await openSheetMidRound()
    await pick(t.scope.which, new RegExp(`^${t.scope.hard}`))
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    expect(getSetting('study.scope', 'none')).toBe('all')

    await pick(t.scope.which, new RegExp(`^${t.scope.all}`))
    fireEvent.click(screen.getByRole('button', { name: t.app.done }))
    await sheetClosed()

    fireEvent.click(screen.getByText(t.scope.chip(t.scope.all, 3)))
    await pick(t.scope.which, new RegExp(`^${t.scope.hard}`))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await sheetClosed()
    expect(screen.getByText(t.scope.chip(t.scope.all, 3))).toBeTruthy()
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
    expect(getSetting('study.scope', 'none')).toBe('all')

    // The thrown-away draft does not come back with the next opening.
    fireEvent.click(screen.getByText(t.scope.chip(t.scope.all, 3)))
    expect(await screen.findByRole('button', { name: t.app.done })).toBeTruthy()
  })

  it('restarts from the scope sheet with an undo for the answered round', async () => {
    await openSheetMidRound()
    await pick(t.scope.which, new RegExp(`^${t.scope.hard}`))
    apply()
    await screen.findByText(t.scope.chip(t.scope.hard, 1))
    expect(screen.getByText(t.study.progress(1, 1))).toBeTruthy()
    expect(screen.getByText(t.study.restarted)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: t.app.undo }))
    await screen.findByText(t.scope.chip(t.scope.all, 3))
    expect(screen.getByText(t.study.progress(2, 3))).toBeTruthy()
  })
})
