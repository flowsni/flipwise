import { expect, type Page, test } from '@playwright/test'
import { openApp, seedDeck, where } from './helpers'

test('«←» is one step back, so the system «назад» does not return to the deck', async ({
  page,
}) => {
  await openApp(page)
  await page.locator('main a[href^="#/deck/"]').first().click()
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Мои наборы')

  await page.getByRole('button', { name: 'Назад' }).click()
  await expect.poll(() => where(page)).toMatchObject({ hash: '', idx: 0 })

  await page.goBack() // leaves the app: there is no deck entry behind «←»
  expect(page.url()).toBe('about:blank')
})

test('«←» on the first entry goes to the parent without adding history', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 5)
  await page.goto('about:blank')
  await page.goto('/#/deck/big')
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect.poll(() => where(page)).toMatchObject({ hash: '#/', idx: 0 })
})

test('deleting a deck and going back lands where the deck was opened from', async ({ page }) => {
  await openApp(page)
  await page.locator('main a[href^="#/deck/"]').first().click()
  await page.getByRole('button', { name: 'Ещё' }).first().click()
  await page.getByRole('menuitem', { name: /Удалить/ }).click()
  await expect.poll(() => where(page)).toMatchObject({ hash: '', idx: 0 })
})

test('cold-opening a big deck does not shift the list', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 300)
  await page.evaluate(() => {
    const seen = new Set<number>()
    ;(window as unknown as { __seen: Set<number> }).__seen = seen
    const tick = () => {
      const el = document.querySelector('#cards-title')
      if (el) seen.add(Math.round(el.getBoundingClientRect().top + scrollY))
      requestAnimationFrame(tick)
    }
    tick()
    location.hash = '#/deck/big'
  })
  await page.waitForTimeout(1500)
  const positions = await page.evaluate(() => [
    ...(window as unknown as { __seen: Set<number> }).__seen,
  ])
  expect(positions).toHaveLength(1)
})

test('search → card keeps the page at the found card', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 300)
  await page.goto('/#/search?q=word%20number%20250')
  await page.locator('a[href*="card=big250"]').first().click()
  const top = () =>
    page.evaluate(() => {
      // The search page has a row with the same data-card while it leaves.
      const el = document.querySelector('#deck-cards [data-card="big250"]')
      return el ? Math.round(el.getBoundingClientRect().top) : null
    })
  const height = page.viewportSize()?.height ?? 0
  // The scroll happens a frame after the card mounts: wait until it is in view.
  await expect
    .poll(async () => {
      const y = await top()
      return y !== null && y > 0 && y < height
    })
    .toBe(true)
  const first = await top()
  await page.waitForTimeout(1200)
  expect(await top()).toBe(first) // no jump to the top afterwards
})

test('the search field updates the URL only after a pause', async ({ page }) => {
  await openApp(page)
  await page.goto('/#/search')
  await page.locator('input[type=search]').pressSequentially('apple', { delay: 40 })
  expect(await where(page).then((w) => w.hash)).toBe('#/search')
  await expect.poll(() => where(page).then((w) => w.hash)).toBe('#/search?q=apple')
})

test('home has a single «Создать набор» button on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only')
  await openApp(page)
  await expect(
    page.getByRole('button', { name: 'Создать набор' }).filter({ visible: true }),
  ).toHaveCount(1)
})

test('text import into a deck shows the new cards, undoes, and drops the undo on leaving', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'big', 30)
  await page.locator('main a[href="#/deck/big"]').click()
  const rows = page.locator('#deck-cards [data-card]')
  await expect(rows).toHaveCount(30)
  const importText = async () => {
    await page.getByRole('button', { name: 'Ещё', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Импорт текста' }).click()
    const field = page.getByRole('dialog').locator('textarea')
    await expect(field).toHaveValue('') // the sheet clears the last text once it opens
    await field.fill('zebra\tзебра\nyak\tяк')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Импортировать/ })
      .click()
  }
  await importText()
  await expect(rows.filter({ hasText: 'zebra' })).toBeInViewport()
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(rows).toHaveCount(30)

  await importText()
  await expect(rows).toHaveCount(32)
  await page.getByRole('button', { name: 'Назад', exact: true }).click()
  await expect(page.locator('main a[href="#/deck/big"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Отменить', exact: true })).toHaveCount(0)
})

/** Lowest opacity and the «Создать набор» offset from the screen bottom, over every frame. */
async function watchFrames(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __opacity: number; __gaps: number[]; __raf: number }
    cancelAnimationFrame(w.__raf)
    w.__opacity = 1
    w.__gaps = []
    const tick = () => {
      const wrapper = document.querySelector('#root > div')
      if (wrapper) w.__opacity = Math.min(w.__opacity, Number(getComputedStyle(wrapper).opacity))
      const create = [...document.querySelectorAll('button')].find(
        (b) =>
          b.textContent === 'Создать набор' &&
          getComputedStyle(b.parentElement!).position === 'fixed',
      )
      if (create) w.__gaps.push(innerHeight - create.parentElement!.getBoundingClientRect().bottom)
      w.__raf = requestAnimationFrame(tick)
    }
    tick()
  })
}
const frames = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __opacity: number; __gaps: number[] }
    return { opacity: w.__opacity, gaps: w.__gaps }
  })

test('«←» slides the page in, the system «назад» does not', async ({ page }) => {
  await openApp(page)
  const deck = page.locator('main a[href^="#/deck/"]').first()
  await deck.click()
  await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible()
  await page.waitForTimeout(600)

  await watchFrames(page)
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(deck).toBeVisible()
  await page.waitForTimeout(600)
  expect((await frames(page)).opacity).toBeLessThan(1)

  await deck.click()
  await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible()
  await page.waitForTimeout(600)
  await watchFrames(page)
  await page.goBack()
  await expect(deck).toBeVisible()
  await page.waitForTimeout(600)
  expect((await frames(page)).opacity).toBe(1)

  // «Вперёд» straight after «←» is the system's step too.
  await deck.click()
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(deck).toBeVisible()
  await page.waitForTimeout(330) // the slide is over, the 500 ms window is not
  await watchFrames(page)
  await page.goForward()
  await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible()
  await page.waitForTimeout(100)
  expect((await frames(page)).opacity).toBe(1)
})

test('«←» home keeps the scroll position and «Создать набор» stays at the bottom', async ({
  page,
  isMobile,
}) => {
  await openApp(page)
  // Enough compact tiles (more than 12 decks) for the list to scroll.
  for (let i = 0; i < 24; i++) await seedDeck(page, `deck${i}`, 1)
  // Mid-list: at the very bottom the page's bottom and the screen's would coincide.
  const deck = page.locator('main a[href="#/deck/deck6"]')
  await deck.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(0)
  await deck.click()
  await page.waitForTimeout(600)

  await watchFrames(page)
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(deck).toBeVisible()
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => scrollY)).toBe(before)
  if (isMobile) {
    const { gaps } = await frames(page)
    expect(gaps.length).toBeGreaterThan(0)
    expect(Math.max(...gaps.map(Math.abs))).toBeLessThan(1)
  }
})

test('search finds a deck by its title and opens it', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'verbs', 2, undefined, 'Неправильные глаголы')
  await page.goto('/#/search?q=%D0%B3%D0%BB%D0%B0%D0%B3') // «глаг»
  await page.getByRole('link', { name: /Неправильные глаголы/ }).click()
  await expect.poll(() => where(page)).toMatchObject({ hash: '#/deck/verbs' })
})

test('Enter in the search field hides the keyboard', async ({ page }) => {
  await openApp(page)
  await page.goto('/#/search')
  const field = page.getByRole('searchbox')
  await field.fill('word')
  await field.press('Enter')
  await expect(field).not.toBeFocused()
})
