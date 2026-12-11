import { expect, type Page, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

const deckId = 'timed-match'

const tile = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true })

const roundStart = Date.UTC(2026, 0, 1)

async function playRound(page: Page, durationMs: number) {
  await page.clock.setFixedTime(new Date(roundStart))
  await page.getByRole('button', { name: 'Начать' }).click()
  const labels = await page.locator('button[aria-pressed]').allTextContents()
  const indexes = [
    ...new Set(labels.map((label) => label.trim().match(/^word number (\d+)$/)?.[1])),
  ].filter((index): index is string => index !== undefined)
  expect(indexes.length).toBeGreaterThanOrEqual(2)
  for (const [position, index] of indexes.entries()) {
    if (position === indexes.length - 1) {
      await page.clock.setFixedTime(new Date(roundStart + durationMs))
    }
    await tile(page, `word number ${index}`).click()
    await tile(page, `перевод слова ${index}`).click()
  }
  await expect(page.getByRole('heading', { name: 'Раунд завершён' })).toBeVisible()
  // The record is shown once saveMatchBest resolves; reloading earlier would abort the write.
  await expect(page.getByText(/Рекорд ·/)).toBeVisible()
}

test('match opens from the deck and direct route, with a working keyboard round', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, deckId, 6)
  await page.goto(`/`)
  await page.goto(`/#/deck/${deckId}`)

  await page.getByRole('link', { name: /Подбор пар/ }).click()
  await expect(page).toHaveURL(new RegExp(`/deck/${deckId}/match$`))
  await expect(page.getByRole('heading', { name: 'Подбор пар' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Начать' })).toBeVisible()

  await page.goto(`/#/deck/${deckId}/match`)
  await expect(page.getByRole('heading', { name: 'Подбор пар' })).toBeVisible()
  await page.getByRole('button', { name: 'Начать' }).click()

  const buttons = page.getByRole('button')
  await expect(buttons.filter({ hasText: 'word number' }).first()).toBeVisible()
  await expect(page.getByRole('timer')).toBeVisible()

  const firstTerm = tile(page, 'word number 0')
  await firstTerm.focus()
  await page.keyboard.press('Enter')
  await expect(firstTerm).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(firstTerm).toHaveAttribute('aria-pressed', 'false')

  // Choose a term and a different card's definition to exercise the one-second penalty.
  const visibleLabels = await page.getByRole('button').allTextContents()
  const termLabel = visibleLabels.find((label) => /^word number \d+$/.test(label.trim()))
  expect(termLabel).toBeTruthy()
  const termIndex = Number(termLabel!.match(/\d+$/)?.[0])
  const otherIndex = (termIndex + 1) % 6
  const termButton = tile(page, `word number ${termIndex}`)
  const wrongDefinition = tile(page, `перевод слова ${otherIndex}`)
  await termButton.click()
  await wrongDefinition.click()
  await expect(page.getByText('+1 с', { exact: true })).toBeVisible()
  await expect(termButton).toHaveAttribute('aria-pressed', 'false')
})

test('a removed deck shows the not-found page on a direct match URL', async ({ page }) => {
  await openApp(page)
  await page.goto('/#/deck/missing-match-deck/match')
  await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible()
})

test('a short deck shows why a round cannot start', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'timed-match-short', 1)
  await page.goto('/#/deck/timed-match-short/match')
  await expect(page.getByText(/Нужны хотя бы две карточки/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Начать' })).toHaveCount(0)
})

test('removing the tallest tile keeps the next target at its original screen position', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.5
  })
  await page.setViewportSize({ width: 320, height: 900 })
  await openApp(page)
  await seedDeck(page, 'timed-match-layout', 6)
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('flipwise')
      request.onsuccess = () => resolve(request.result)
    })
    const tx = db.transaction('cards', 'readwrite')
    const store = tx.objectStore('cards')
    for (let index = 0; index < 6; index++) {
      const request = store.get(`timed-match-layout${index}`)
      request.onsuccess = () => {
        const card = request.result
        card.term = `word number ${index}`
        card.definition = `перевод слова ${index}${index === 0 ? ` ${'очень длинное определение '.repeat(24)}` : ''}`
        store.put(card)
      }
    }
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve()
    })
  })
  await page.goto('/#/deck/timed-match-layout/match')
  await page.addStyleTag({ content: 'html { font-size: 24px; }' })
  await page.getByRole('button', { name: 'Начать' }).click()

  const tallText = `перевод слова 0 ${'очень длинное определение '.repeat(24)}`
  const tallTile = tile(page, tallText)
  await tallTile.scrollIntoViewIfNeeded()
  // Select the partner first, then scroll to the tall tile. Only the match should affect layout.
  await tile(page, 'word number 0').click()
  await tallTile.scrollIntoViewIfNeeded()
  const remaining = page.locator('button[aria-pressed]').filter({
    hasNotText: /^(word number 0|перевод слова 0)/,
  })
  const bounds = () =>
    remaining.evaluateAll((buttons) =>
      buttons.map((button) => button.getBoundingClientRect().toJSON()),
    )
  const before = await bounds()
  const tallBounds = await tallTile.boundingBox()
  expect(tallBounds).not.toBeNull()
  expect(before.some((rect) => rect.y === tallBounds!.y)).toBe(true)
  const scrollY = await page.evaluate(() => window.scrollY)
  // At 24px the tall row is taller than the viewport, so aim at the visible part, not the centre.
  const next = before.findIndex((rect) => rect.y < 900 && rect.y + rect.height > 0)
  expect(next).toBeGreaterThanOrEqual(0)
  await tallTile.click()
  await expect(tallTile).toBeHidden()
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)
  expect(await bounds()).toEqual(before)
  const rect = before[next]!
  const visibleMiddle = (Math.max(rect.y, 0) + Math.min(rect.y + rect.height, 900)) / 2
  await page.mouse.click(rect.x + rect.width / 2, visibleMiddle)
  await expect(remaining.nth(next)).toHaveAttribute('aria-pressed', 'true')
})

test('two tabs keep the fastest record in either completion order after reload', async ({
  page,
  context,
}) => {
  await openApp(page)
  await seedDeck(page, 'timed-match-race-a', 6)
  await seedDeck(page, 'timed-match-race-b', 6)

  const second = await context.newPage()
  const runOrder = async (deck: string, fasterFirst: boolean) => {
    await page.goto(`/#/deck/${deck}/match`)
    await second.goto(`/#/deck/${deck}/match`)
    if (fasterFirst) {
      await playRound(page, 9_000)
      await playRound(second, 12_000)
    } else {
      await playRound(second, 12_000)
      await playRound(page, 9_000)
    }
    await page.reload()
    await second.reload()
    await expect(page.getByText(/Рекорд · 9,0 с/)).toBeVisible()
    await expect(second.getByText(/Рекорд · 9,0 с/)).toBeVisible()
  }
  await runOrder('timed-match-race-a', false)
  await runOrder('timed-match-race-b', true)
  await second.close()
})

test('keyboard completion restores focus, counts one penalty and resets on replay and back', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'timed-match-keyboard', 2)
  await page.goto('/#/deck/timed-match-keyboard')
  await page.getByRole('link', { name: /Подбор пар/ }).click()
  await page.clock.setFixedTime(new Date(roundStart))
  await page.getByRole('button', { name: 'Начать' }).click()
  await expect(page.locator('button[aria-pressed]').first()).toBeFocused()

  const press = async (label: string, key = 'Enter') => {
    await tile(page, label).focus()
    await page.keyboard.press(key)
  }
  await press('word number 0')
  await press('перевод слова 1', 'Space')
  await expect(page.getByText('+1 с', { exact: true })).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText('1,0 с')
  await press('word number 0')
  await expect(page.getByText('+1 с', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('timer')).toHaveText('1,0 с')
  await press('перевод слова 0', 'Space')
  await expect(page.locator('button[aria-pressed]:enabled:focus')).toHaveCount(1)

  // Simulate the refresh dispatched when a suspended tab becomes visible again.
  await page.clock.setFixedTime(new Date(roundStart + 60_000))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('timer')).toHaveText('61,0 с')
  await press('word number 1')
  await press('перевод слова 1', 'Space')
  const heading = page.getByRole('heading', { name: 'Раунд завершён' })
  await expect(heading).toBeFocused()
  await expect(page.getByText('Ошибки · 1', { exact: true })).toBeVisible()
  await expect(page.getByText('61,0 с', { exact: true }).first()).toBeVisible()

  await page.getByRole('button', { name: 'Ещё раунд' }).click()
  await expect(page.getByRole('timer')).toHaveText('0,0 с')
  await expect(page.locator('button[aria-pressed="false"]:enabled')).toHaveCount(4)
  await expect(page.locator('button[aria-pressed]').first()).toBeFocused()
  await page.goBack()
  await expect(page).toHaveURL(/\/deck\/timed-match-keyboard$/)
  await page.getByRole('link', { name: /Подбор пар/ }).click()
  await expect(page.getByRole('button', { name: 'Начать' })).toBeVisible()
  await expect(page.getByRole('timer')).toHaveCount(0)
})
