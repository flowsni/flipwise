import { expect, type Locator, type Page, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

const LONG = 'a'.repeat(80)

test('a long word does not widen the deck page', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'long', 5, LONG)
  await page.goto('/#/deck/long')
  const row = page.locator('[data-card]').first()
  await row.waitFor()
  await page.waitForTimeout(400)
  const m = await page.evaluate(() => {
    const li = document.querySelector('[data-card]') as HTMLElement
    const btns = [...li.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right)
    return {
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      right: Math.max(0, ...btns),
      liRight: li.getBoundingClientRect().right,
    }
  })
  expect(m.sw).toBeLessThanOrEqual(m.iw)
  expect(m.right).toBeLessThanOrEqual(m.iw)
  expect(m.liRight).toBeLessThanOrEqual(m.iw)
})

test('import sheet: the button label fits, the separator error has its own line', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openApp(page)
  await page.goto('/#/new')
  await page.getByRole('button', { name: 'Импорт текста' }).click()
  const dialog = page.getByRole('dialog')
  const submit = dialog.getByRole('button', { name: /^Импортировать/ })
  const error = dialog.getByText('Карточки не найдены')
  const fits = () => submit.evaluate((el) => el.scrollWidth <= el.clientWidth)

  await expect(submit).toBeDisabled()
  expect(await fits()).toBe(true)
  await expect(error).toBeHidden() // nothing typed, nothing to complain about

  await dialog.locator('textarea').fill('apple')
  await expect(error).toBeVisible()
  expect(await fits()).toBe(true)

  await dialog.locator('textarea').fill('apple, яблоко')
  await expect(submit).toBeEnabled()
  await expect(error).toBeHidden()
  expect(await fits()).toBe(true)
})

test('import sheet: the preview moves nothing and the sheet scrolls as one', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openApp(page)
  await page.goto('/#/new')
  await page.getByRole('button', { name: 'Импорт текста' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('transform', 'none')
  const before = await dialog.boundingBox()
  const lines = Array.from({ length: 60 }, (_, i) => `word ${i}\tслово ${i}`)
  await dialog.locator('textarea').fill(['no separator', ...lines].join('\n'))
  await expect(dialog.getByText('Пропущено', { exact: true })).toBeAttached()
  expect(await dialog.boundingBox()).toEqual(before)
  const table = dialog.locator('table').locator('..')
  expect(await table.evaluate((el) => getComputedStyle(el).overflowY)).toBe('clip')
})

test('import sheet: stays above the keyboard (fake visualViewport)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  // No browser here opens a real on-screen keyboard: fake what iOS reports when it does.
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), {
      width: 375,
      height: 812,
      offsetTop: 0,
      scale: 1,
    })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    Object.assign(window, {
      __keyboard: (height: number, offsetTop: number) => {
        Object.assign(vv, { height, offsetTop })
        vv.dispatchEvent(new Event('resize'))
      },
    })
  })
  const keyboard = (height: number, top = 0) =>
    page.evaluate(
      ([h, t]) =>
        (window as unknown as { __keyboard: (h: number, t: number) => void }).__keyboard(h!, t!),
      [height, top],
    )
  await openApp(page)
  await page.goto('/#/new')
  await page.getByRole('button', { name: 'Импорт текста' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('transform', 'none')
  const before = await dialog.boundingBox()
  const span = async (locator: Locator) => {
    const box = (await locator.boundingBox())!
    return { top: box.y, bottom: box.y + box.height }
  }
  const submit = dialog.getByRole('button', { name: /^Импортировать/ })

  await keyboard(400)
  await expect.poll(async () => (await span(dialog)).bottom).toBeLessThanOrEqual(400)
  expect((await span(dialog)).top).toBeGreaterThanOrEqual(0)
  const lines = Array.from({ length: 60 }, (_, i) => `word ${i}\tслово ${i}`)
  await dialog.locator('textarea').fill(lines.join('\n'))
  expect((await span(submit)).bottom).toBeLessThanOrEqual(400)
  const last = dialog.locator('tbody tr').last()
  await last.scrollIntoViewIfNeeded()
  expect((await span(last)).bottom).toBeLessThanOrEqual((await span(submit)).top)

  await keyboard(400, 120)
  await expect.poll(async () => (await span(dialog)).top).toBeGreaterThanOrEqual(120)
  expect((await span(dialog)).bottom).toBeLessThanOrEqual(520)

  // Too little room (landscape): the sheet is left as it is.
  await keyboard(200)
  await expect.poll(() => dialog.boundingBox()).toEqual(before)

  await keyboard(812)
  await expect.poll(() => dialog.boundingBox()).toEqual(before)

  // A focused field stays visible as the keyboard takes room, in two steps like iOS does.
  await dialog.getByText('Своё', { exact: true }).first().click()
  const custom = dialog.getByRole('textbox', { name: 'Между термином и определением' })
  await custom.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }))
  await keyboard(500)
  await keyboard(300)
  await expect
    .poll(async () => (await span(custom)).bottom - (await span(submit)).top)
    .toBeLessThanOrEqual(0)
})

test('long word and fast swipes never widen the flashcards page', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'long', 5, LONG)
  await page.goto('/#/deck/long/flashcards')
  await page.locator('[lang]').filter({ hasText: LONG }).first().waitFor()
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const w = window as unknown as { __max: number }
    w.__max = 0
    const tick = () => {
      w.__max = Math.max(w.__max, document.documentElement.scrollWidth - innerWidth)
      requestAnimationFrame(tick)
    }
    tick()
  })
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(800)
  expect(await page.evaluate(() => (window as unknown as { __max: number }).__max)).toBe(0)
  const card = await page.evaluate(() => {
    const face = [...document.querySelectorAll('[lang]')].find((e) =>
      e.textContent?.includes('aaaa'),
    )
    return { text: face?.scrollWidth ?? 0, face: face?.clientWidth ?? 0 }
  })
  expect(card.text).toBeLessThanOrEqual(card.face)
})

test('12 arrow presses at 0.6s intervals are all counted at 4× CPU @perf', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CPU throttling is a Chrome feature')
  await openApp(page)
  await seedDeck(page, 'long', 12)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto('/#/deck/long/flashcards')
  await page
    .getByText('Круг пройден')
    .or(page.getByText('1 из 12', { exact: true }))
    .first()
    .waitFor()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(600)
  }
  await expect(page.getByRole('heading', { name: 'Отличная работа!' })).toBeVisible()
})

test('undo while the card flies out is ignored and nothing is skipped', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'long', 5)
  await page.goto('/#/deck/long/flashcards')
  await page.getByText('1 из 5', { exact: true }).waitFor()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(800)
  await expect(page.getByText('2 из 5', { exact: true })).toBeVisible()
  // History is not empty now, so an unprotected undo would really run.
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(800)
  await expect(page.getByText('3 из 5', { exact: true })).toBeVisible()
  await page.keyboard.press('Backspace')
  await expect(page.getByText('2 из 5', { exact: true })).toBeVisible()
})

test('touching the flying card does not freeze it', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'long', 5)
  await page.goto('/#/deck/long/flashcards')
  await page.getByText('1 из 5', { exact: true }).waitFor()
  await page.keyboard.press('ArrowRight')
  const box = (await page.locator('[role="button"][aria-label*="Перевернуть"]').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForTimeout(800)
  await expect(page.getByText('2 из 5', { exact: true })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('3 из 5', { exact: true })).toBeVisible()
})

test('Test: Enter in a written answer moves to the next question and keeps the field focused', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'big', 12)
  await page.goto('/#/deck/big/test')
  await page.getByLabel('Выбор из вариантов').uncheck()
  await page.getByLabel('Верно / неверно').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const field = page.getByRole('textbox')
  const group = (i: number) => page.getByRole('group', { name: `Вопрос ${i} из 12`, exact: true })
  await expect(field).toBeFocused()
  await expect(field).toHaveAttribute('enterkeyhint', 'next')
  // The same node all the way: a remounted field would close the iOS keyboard even if refocused.
  await field.evaluate((el) => {
    el.dataset.e2e = 'kept'
    el.addEventListener('blur', () => {
      el.dataset.e2e = 'blurred'
    })
  })
  await field.fill('ответ')
  await page.keyboard.press('Enter')
  await expect(group(2)).toBeVisible()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('')
  for (let i = 2; i < 12; i++) {
    await expect(group(i)).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(group(12)).toBeVisible()
  await expect(field).toBeFocused()
  await expect(field).toHaveAttribute('enterkeyhint', 'done')
  await expect(field).toHaveAttribute('data-e2e', 'kept')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Без ответа: 11' })).toBeVisible()
  await expect(page).toHaveURL(/\/test/) // Enter did not submit the whole test
})

test.describe('toasts stay clear of the bottom buttons', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  const toastAt = (page: Page, placement: 'bottom' | 'raised' | 'top') =>
    page.locator(`[data-placement="${placement}"]`)

  /** Waits for the enter spring to settle, then compares the two rectangles. */
  async function expectApart(toast: Locator, button: Locator) {
    await expect(toast).toHaveCSS('transform', 'none')
    const a = (await toast.boundingBox())!
    const b = (await button.boundingBox())!
    expect(a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
  }

  async function deleteDeck(page: Page, id: string) {
    await page.locator(`main a[href="#/deck/${id}"]`).click()
    await page.getByRole('button', { name: 'Ещё', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Удалить набор' }).click()
  }

  test('home: above «Создать набор», «Отменить» works', async ({ page }) => {
    await openApp(page)
    await seedDeck(page, 'big', 5)
    await deleteDeck(page, 'big')
    const toast = toastAt(page, 'raised')
    await expectApart(toast, page.getByRole('button', { name: 'Создать набор' }))
    await toast.getByRole('button', { name: 'Отменить' }).click()
    await expect(page.locator('main a[href="#/deck/big"]')).toBeVisible()
  })

  test('editor: above «Добавить карточку»', async ({ page }) => {
    await openApp(page)
    await page.goto('/#/new')
    await page.getByRole('button', { name: 'Импорт текста' }).click()
    await page.getByRole('dialog').locator('textarea').fill('apple - яблоко')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Импортировать/ })
      .click()
    await expectApart(
      toastAt(page, 'raised'),
      page.getByRole('button', { name: 'Добавить карточку' }),
    )
  })

  test('a toast carried to flashcards moves to the top', async ({ page }) => {
    await openApp(page)
    await seedDeck(page, 'big', 5)
    await page.goto('/#/deck/big')
    await page.getByRole('button', { name: 'Ещё: word number 4' }).click()
    await page.getByRole('menuitem', { name: 'Удалить карточку' }).click()
    await page
      .getByRole('link', { name: /^Карточки/ })
      .first()
      .click()
    const toast = toastAt(page, 'top')
    const know = page.getByRole('button', { name: 'Знаю', exact: true })
    await expectApart(toast, know)
    await expectApart(toast, page.getByRole('button', { name: 'Учу', exact: true }))
    await know.click()
    await expect(page.getByRole('progressbar', { name: '2 из 4' })).toBeVisible()
  })

  test('a long deck title takes at most two lines', async ({ page }) => {
    await openApp(page)
    await seedDeck(page, 'big', 5, undefined, 'Щ'.repeat(100))
    await deleteDeck(page, 'big')
    const text = toastAt(page, 'raised').locator('span').first()
    await expect(text).toHaveText(/^Удалён набор/)
    const lines = await text.evaluate(
      (el) => el.clientHeight / Number.parseFloat(getComputedStyle(el).lineHeight),
    )
    expect(lines).toBeLessThanOrEqual(2.1)
  })
})

test('revealing an example translation grows the row smoothly, hiding shrinks it', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'ex', 1)
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('flipwise')
      req.onsuccess = () => resolve(req.result)
    })
    const tx = db.transaction('cards', 'readwrite')
    const store = tx.objectStore('cards')
    const get = store.get('ex0')
    get.onsuccess = () => {
      store.put({
        ...get.result,
        examples: {
          items: [
            {
              text: 'The word shows up in a short sentence.',
              translation:
                'Длинный перевод примера, который занимает две или три строки на узком экране телефона, чтобы рост был заметен.',
            },
          ],
          provider: 'anthropic',
          model: 'test',
          createdAt: Date.now(),
        },
      })
    }
    await new Promise((resolve) => {
      tx.oncomplete = resolve
    })
  })
  await page.reload()
  await page.goto('/#/deck/ex')
  await page.locator('[data-card] button[aria-label^="Есть примеры"]').first().click()
  await expect(page.getByRole('dialog')).toHaveCSS('transform', 'none')
  const row = page.getByRole('dialog').locator('button[aria-expanded]').locator('..')
  await expect(row).toHaveCSS('opacity', '1')
  await expect(row).toHaveCSS('transform', 'none')

  // Click and sampling in one evaluate: a separate click would race the first frames.
  const sample = () =>
    page.evaluate(async () => {
      const btn = document.querySelector('[role="dialog"] button[aria-expanded]') as HTMLElement
      const row = btn.parentElement as HTMLElement
      const first = row.getBoundingClientRect().height
      let prev = first
      let minStep = 0
      let maxStep = 0
      btn.click()
      const end = performance.now() + 600
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame)
        const h = row.getBoundingClientRect().height
        minStep = Math.min(minStep, h - prev)
        maxStep = Math.max(maxStep, h - prev)
        prev = h
      }
      return { first, last: prev, minStep, maxStep }
    })

  const open = await sample()
  expect(open.minStep).toBeGreaterThanOrEqual(-1)
  expect(open.last).toBeGreaterThan(open.first)

  const close = await sample()
  expect(close.maxStep).toBeLessThanOrEqual(1)
  expect(close.last).toBeLessThan(close.first)
})

test('the search field reaches the right edge', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openApp(page)
  await page.goto('/#/search')
  const gap = await page
    .getByRole('searchbox')
    .evaluate((el) => innerWidth - el.getBoundingClientRect().right)
  expect(gap).toBeLessThanOrEqual(17)
})

test('an empty deck has no progress ring', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'empty', 0)
  // Not page-wide: the settings and «…» icons draw circles too.
  const tile = page.locator('main a[href="#/deck/empty"]')
  await expect(tile.locator('svg circle')).toHaveCount(0)
  await tile.click()
  const header = page.locator('main header')
  await expect(header).toBeVisible()
  await expect(header.locator('svg circle')).toHaveCount(0)
})
