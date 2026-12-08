import { expect, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

test('flashcards advance by button, keyboard and drag, and can be undone', async ({ page }) => {
  await openApp(page)
  await page.getByRole('button', { name: 'Создать набор' }).click()
  await page.getByLabel('Название', { exact: true }).fill('Проверка интерфейса')
  const terms = page.getByPlaceholder('Термин', { exact: true })
  const definitions = page.getByPlaceholder('Определение', { exact: true })
  await terms.first().fill('apple')
  await definitions.first().fill('яблоко')
  await terms.nth(1).fill('pear')
  await definitions.nth(1).fill('груша')
  await page.getByRole('button', { name: 'Создать', exact: true }).click()
  await page.getByRole('link', { name: /^Карточки/ }).click()

  const apple = page.getByRole('button', { name: 'Перевернуть карточку. apple' })
  const pear = page.getByRole('button', { name: 'Перевернуть карточку. pear' })
  const first = page.getByRole('progressbar', { name: '1 из 2' })
  const second = page.getByRole('progressbar', { name: '2 из 2' })
  await expect(apple).toBeVisible()
  await page.getByRole('button', { name: 'Учу', exact: true }).click()
  await expect(pear).toBeVisible()
  await expect(second).toBeVisible()
  await page.getByRole('button', { name: 'Знаю', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Круг пройден' })).toBeVisible()

  await page.getByRole('button', { name: 'Начать заново', exact: true }).click()
  await expect(apple).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(second).toBeVisible()
  await page.getByRole('button', { name: 'Отменить последний свайп' }).click()
  await expect(first).toBeVisible()
  await expect(pear).toBeHidden()
  await apple.click({ trial: true })

  const box = await apple.boundingBox()
  if (!box) throw new Error('apple is outside the viewport')
  const x = box.x + box.width / 4
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y)
  await expect.poll(async () => (await apple.boundingBox())?.x ?? box.x).toBeGreaterThan(box.x + 10)
  await page.mouse.move(x + 180, y, { steps: 5 })
  await expect
    .poll(async () => (await apple.boundingBox())?.x ?? box.x)
    .toBeGreaterThan(box.x + 110)
  await page.mouse.up()
  await expect(second).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'Отличная работа!' })).toBeVisible()
})

test('flashcards continue from the same card, or start over', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'resume', 5)
  await page.locator('main a[href="#/deck/resume"]').click()
  // A seeded deck has hard words, so there is a second «Карточки» link: take the tile.
  await page.getByRole('link', { name: /^Карточки Листайте/ }).click()

  const card = (n: number) =>
    page.getByRole('button', { name: `Перевернуть карточку. word number ${n}`, exact: true })
  for (const n of [0, 1]) {
    await expect(card(n)).toBeVisible()
    await page.getByRole('button', { name: 'Знаю', exact: true }).click()
    await expect(page.getByRole('progressbar', { name: `${n + 2} из 5` })).toBeVisible()
  }

  await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(page.getByText('Карточка 3 из 5')).toBeVisible()
  await page.getByRole('link', { name: 'Продолжить' }).click()
  await expect(card(2)).toBeVisible()
  await expect(page.getByRole('progressbar', { name: '3 из 5' })).toBeVisible()

  // A reload on the study screen continues too.
  await page.reload()
  await expect(card(2)).toBeVisible()

  await page.goBack()
  await page.getByRole('link', { name: 'Начать карточки заново' }).click()
  await expect(card(0)).toBeVisible()
  await expect(page.getByRole('progressbar', { name: '1 из 5' })).toBeVisible()
  await expect(page.getByText('Начали заново')).toBeVisible()
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(card(2)).toBeVisible()
})

test('an empty deck says why Flashcards are unavailable', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'empty', 0)
  await page.locator('main a[href="#/deck/empty"]').click()
  await expect(page.getByText('Сначала добавьте карточки')).toBeVisible()
})

test('«Отменить» does not fly the card across under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openApp(page)
  await seedDeck(page, 'calm', 3)
  await page.goto('/#/deck/calm/flashcards')
  await page.getByRole('button', { name: 'Знаю', exact: true }).click()
  await expect(page.getByRole('progressbar', { name: '2 из 3' })).toBeVisible()
  // Wait for the swiped card to unmount: an undo during its exit would reuse that node.
  await expect(page.locator('[aria-label$="word number 0"]')).toHaveCount(0)
  await page.evaluate(() => {
    const w = window as unknown as { __shift: number; __frames: number }
    w.__shift = 0
    w.__frames = 0
    const tick = () => {
      for (const card of document.querySelectorAll('[aria-label$="word number 0"]')) {
        const { transform } = getComputedStyle(card.parentElement!)
        w.__frames++
        if (transform !== 'none')
          w.__shift = Math.max(w.__shift, Math.abs(new DOMMatrix(transform).m41))
      }
      requestAnimationFrame(tick)
    }
    tick()
  })
  await page.getByRole('button', { name: 'Отменить последний свайп' }).click()
  await page.waitForTimeout(500)
  const seen = await page.evaluate(() => {
    const w = window as unknown as { __shift: number; __frames: number }
    return { shift: w.__shift, frames: w.__frames }
  })
  expect(seen.frames).toBeGreaterThan(0)
  expect(seen.shift).toBeLessThan(1)
})
