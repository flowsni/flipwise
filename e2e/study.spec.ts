import { expect, type Page, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

test('a wrong choice in Learn does not move the options', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 30)
  await page.goto('/#/deck/big/learn')
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const options = page.locator('fieldset button')
  await options.first().waitFor()
  await page.waitForTimeout(600) // the question's enter animation
  const tops = () =>
    options.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
  const before = await tops()

  // «word number N» → «перевод слова N»: pick any option that is not the right one.
  const prompt = (await page.locator('p[lang="en"]').first().textContent())?.trim() ?? ''
  const right = `перевод слова ${prompt.split(' ').at(-1)}`
  const wrong = options.filter({ hasNotText: right }).first()
  await wrong.click()
  await expect(page.getByRole('status')).toHaveText('Неверно')
  await page.waitForTimeout(600)
  expect(await tops()).toEqual(before)
})

async function startWrittenTest(page: Page) {
  await page.goto('/#/deck/big/test')
  await page.getByLabel('Выбор из вариантов').uncheck()
  await page.getByLabel('Верно / неверно').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
}

function testQuestion(page: Page, index: number, total: number) {
  return page.getByRole('group', { name: `Вопрос ${index} из ${total}`, exact: true })
}

function readProgress(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('flipwise')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const records = await new Promise<
        { cardId: string; correct: number; wrong: number; lastSeenAt: number }[]
      >((resolve, reject) => {
        const request = db.transaction('progress').objectStore('progress').getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      return Object.fromEntries(records.map((record) => [record.cardId, record]))
    } finally {
      db.close()
    }
  })
}

/** Waits until question `index` has replaced the leaving one and returns its prompt. */
async function shownPrompt(page: Page, index: number, total: number) {
  const heading = page.locator('h2[lang="en"]')
  await expect(heading).toHaveCount(1)
  await expect(heading).toHaveText(new RegExp(`^Вопрос ${index} из ${total}: `))
  return ((await heading.textContent()) ?? '').replace(/^Вопрос \d+ из \d+: /, '')
}

for (const startAgain of [false, true]) {
  test(`«Заново» can be undone from ${startAgain ? 'a new test' : 'setup'}`, async ({ page }) => {
    await openApp(page)
    await seedDeck(page, 'big', 20)
    await startWrittenTest(page)
    const field = page.getByRole('textbox')
    const firstPrompt = await shownPrompt(page, 1, 20)
    await field.fill('раньше')
    await page.goto('/#/deck/big')
    await page.getByRole('link', { name: 'Начать тест заново' }).click()
    await expect(page.getByRole('heading', { name: 'Тест', exact: true })).toBeVisible()
    if (startAgain) {
      await page.getByRole('button', { name: 'Начать', exact: true }).click()
      await shownPrompt(page, 1, 20)
    }
    await page.getByRole('button', { name: 'Отменить' }).click()
    await expect(testQuestion(page, 2, 20)).toBeVisible()
    await expect(field).toHaveValue('')
    await page.getByRole('button', { name: 'Назад', exact: true }).click()
    expect(await shownPrompt(page, 1, 20)).toBe(firstPrompt)
    await expect(field).toHaveValue('раньше')
    await expect(page.getByRole('dialog')).toBeHidden()
  })
}

test('skips do not touch card progress or count as mistakes', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 10)
  await startWrittenTest(page)
  const before = await readProgress(page)
  expect(before.big0).toBeDefined()
  expect(before.big1).toBeUndefined()
  const typed: Record<string, string> = {
    'word number 1': '   ',
    'word number 2': 'перевод слова 2',
    'word number 3': 'перевдо слова 3',
    'word number 4': 'zzz',
  }
  const prompts: string[] = []
  for (let i = 1; i <= 10; i++) {
    const prompt = await shownPrompt(page, i, 10)
    prompts.push(prompt)
    if (typed[prompt]) await page.getByRole('textbox').fill(typed[prompt])
    await page.getByRole('textbox').press('Enter')
  }
  await page.getByRole('dialog', { name: 'Без ответа: 7' }).waitFor()
  await page.getByRole('button', { name: 'Всё равно завершить' }).click()
  await expect(page.getByText('2 из 10 верно')).toBeVisible()
  await expect(page.getByText('20%', { exact: true })).toBeVisible()
  for (const summary of ['Верно 1', 'Почти 1', 'Ошибки 1', 'Без ответа: 7']) {
    await expect(page.getByText(summary, { exact: true })).toBeVisible()
  }

  const rows = page.locator('section[aria-labelledby="answers-title"] li')
  const answeredPrompts = ['word number 2', 'word number 3', 'word number 4']
  await expect(rows.locator('p:first-child')).toHaveText([
    'word number 4',
    ...prompts.filter((prompt) => !answeredPrompts.includes(prompt)),
    'word number 3',
    'word number 2',
  ])
  await expect(rows.getByText('нет ответа')).toHaveCount(7)
  for (const n of [0, 1]) {
    const row = rows.filter({ has: page.getByText(`word number ${n}`, { exact: true }) })
    await expect(row.getByText('нет ответа')).toBeVisible()
    await expect(row.getByText(`перевод слова ${n}`, { exact: true })).toBeVisible()
  }
  await expect(rows.getByRole('button', { name: 'Мой ответ верный' })).toHaveCount(1)
  await expect
    .poll(() => readProgress(page))
    .toMatchObject({
      big2: { correct: 1, wrong: 0 },
      big3: { correct: 2, wrong: before.big3?.wrong },
      big4: { correct: 0, wrong: 1 },
    })
  const after = await readProgress(page)
  expect(after.big0).toEqual(before.big0)
  expect(after.big1).toBeUndefined()

  await page.getByRole('button', { name: 'Перепройти ошибки' }).click()
  expect(await shownPrompt(page, 1, 1)).toBe('word number 4')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('Test asks min(20, n) questions of the chosen cards', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 30)
  await page.goto('/#/deck/big/test')
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Вопрос 1 из 20' })).toBeVisible()
})

test('an entirely skipped test requires confirmation and has no mistakes to retry', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'big', 6)
  await page.goto('/#/deck/big/test')
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const skip = page.getByRole('button', { name: 'Пропустить' })
  const confirmation = page.getByRole('dialog', { name: 'Без ответа: 6' })
  const skipAll = async () => {
    for (let i = 1; i <= 6; i++) {
      await shownPrompt(page, i, 6)
      await skip.click()
    }
  }
  await skipAll()
  await expect(confirmation).toBeVisible()
  await expect(
    confirmation.getByText('Итоговый процент учитывает все вопросы, включая пропущенные.'),
  ).toBeVisible()
  await expect(confirmation.getByRole('button', { name: 'Ответить на вопросы' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirmation).toBeHidden()
  // A tap on «Пропустить» keeps a written answer's field focused, so the sheet returns focus there.
  const field = page.getByRole('textbox')
  await expect((await field.count()) ? field : skip).toBeFocused()
  await skip.click()
  await confirmation.getByRole('button', { name: 'Ответить на вопросы' }).click()
  await expect(confirmation).toBeHidden()
  await shownPrompt(page, 1, 6)
  await expect(
    (await field.count()) ? field : page.getByRole('heading', { name: /^Вопрос 1 из 6: / }),
  ).toBeFocused()

  await skipAll()
  await confirmation.getByRole('button', { name: 'Всё равно завершить' }).click()
  await expect(page.getByRole('heading', { name: 'Результат' })).toBeFocused()
  await expect(page.getByText('0 из 6 верно')).toBeVisible()
  await expect(page.getByText('0%', { exact: true })).toBeVisible()
  await expect(page.getByText('Без ответа: 6', { exact: true })).toBeVisible()
  await expect(page.getByText('Ошибки 0')).toBeVisible()
  await expect(page.getByText('нет ответа')).toHaveCount(6)
  await expect(page.getByRole('button', { name: 'Перепройти ошибки' })).toBeHidden()

  await page.getByRole('button', { name: 'Новый тест' }).click()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await expect(testQuestion(page, 1, 6)).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('a selected blank option survives resuming and scores as answered', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 2)
  await page.goto('/#/deck/big/edit')
  await page.getByLabel('Определение 1', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page).toHaveURL(/#\/deck\/big$/)

  await page.goto('/#/deck/big/test')
  await page.getByLabel('Верно / неверно').uncheck()
  await page.getByLabel('Письменный ответ').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  if ((await shownPrompt(page, 1, 2)) !== 'word number 0') {
    await page.getByRole('button', { name: 'Пропустить' }).click()
    await shownPrompt(page, 2, 2)
  }
  // Space selects without moving on, so the test can be left with the blank picked.
  const blank = page.getByRole('radio', { name: 'пустая сторона', exact: true })
  await blank.focus()
  await page.keyboard.press('Space')
  await expect(blank).toBeChecked()
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await page.getByRole('link', { name: 'Продолжить', exact: true }).click()
  await expect(page.getByText('1 из 2', { exact: true })).toBeVisible()
  await expect(page.locator('h2[lang="en"]')).toHaveText(/word number 1$/)
  await page.getByText('перевод слова 1', { exact: true }).click()
  await expect(page.getByText('2 из 2 верно')).toBeVisible()
  await expect(page.getByText('пустая сторона', { exact: true })).toBeVisible()
})

test('resuming opens the first unanswered question; «Ответить на вопросы» returns to it', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'big', 20)
  await startWrittenTest(page)
  const field = page.getByRole('textbox')
  await shownPrompt(page, 1, 20)
  await field.fill('сохранённый ответ')
  await page.goto('/#/deck/big')
  await page.getByRole('link', { name: 'Продолжить', exact: true }).click()
  await shownPrompt(page, 2, 20)
  await expect(field).toBeFocused()

  await field.fill('ещё ответ')
  for (let i = 2; i <= 20; i++) {
    await shownPrompt(page, i, 20)
    await field.press('Enter')
  }
  const confirmation = page.getByRole('dialog', { name: 'Без ответа: 18' })
  await confirmation.getByRole('button', { name: 'Ответить на вопросы' }).click()
  await expect(confirmation).toBeHidden()
  await shownPrompt(page, 3, 20)
  await expect(field).toBeFocused()
  await page.getByRole('button', { name: 'Назад', exact: true }).click()
  await page.getByRole('button', { name: 'Назад', exact: true }).click()
  await shownPrompt(page, 1, 20)
  await expect(field).toHaveValue('сохранённый ответ')
})

test.describe('Test choices', () => {
  async function startChoiceTest(page: Page) {
    await openApp(page)
    await seedDeck(page, 'big', 6)
    await page.goto('/#/deck/big/test')
    await page.getByLabel('Верно / неверно').uncheck()
    await page.getByLabel('Письменный ответ').uncheck()
    await page.getByRole('button', { name: 'Начать', exact: true }).click()
    await shownPrompt(page, 1, 6)
  }
  const options = (page: Page) => page.locator('label:has(input[type="radio"])')

  test('a second tap or key during the swap does not answer the next question', async ({
    page,
  }) => {
    await startChoiceTest(page)
    const box = (await options(page).first().boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    // The second tap lands after the pick delay, while question 1 is leaving.
    await page.waitForTimeout(300)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.keyboard.press('1')
    await shownPrompt(page, 2, 6)
    await page.waitForTimeout(600) // longer than the 250 ms pick delay and the question swap
    await expect(page.locator('h2[lang="en"]')).toHaveText(/^Вопрос 2 из 6/)
    await expect(page.getByText('1 из 6', { exact: true })).toBeVisible()
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
  })

  test('arrows in the options only select; Enter moves on', async ({ page }) => {
    await startChoiceTest(page)
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(600)
    await expect(page.locator('h2[lang="en"]')).toHaveText(/^Вопрос 1 из 6/)
    await expect(page.getByRole('radio').nth(1)).toBeChecked()
    await page.keyboard.press('Enter')
    await shownPrompt(page, 2, 6)
    await page.keyboard.press('3')
    await shownPrompt(page, 3, 6)
    await expect(page.getByText('2 из 6', { exact: true })).toBeVisible()
  })

  test('«Назад» shows the answer and lets it be changed', async ({ page }) => {
    await startChoiceTest(page)
    const back = page.getByRole('button', { name: 'Назад', exact: true })
    await expect(back).toBeHidden()
    await options(page).nth(0).click()
    await shownPrompt(page, 2, 6)
    await back.click()
    await shownPrompt(page, 1, 6)
    await expect(page.getByRole('radio').nth(0)).toBeChecked()
    await expect(page.getByRole('button', { name: 'Далее' })).toBeVisible()
    await options(page).nth(1).click()
    await shownPrompt(page, 2, 6)
    await back.click()
    await shownPrompt(page, 1, 6)
    await expect(page.getByRole('radio').nth(1)).toBeChecked()
  })
})

test('Learn with flashcards only: reveal, then «Знаю» advances', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 10)
  await page.goto('/#/deck/big/learn')
  await page.getByRole('checkbox', { name: 'Карточки' }).check()
  await page.getByLabel('Выбор из вариантов').uncheck()
  await page.getByLabel('Письменный ответ').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const card = page.getByRole('button', { name: /Перевернуть карточку/ })
  await expect(page.getByRole('button', { name: 'Знаю', exact: true })).toBeHidden()
  await card.click()
  await page.getByRole('button', { name: 'Знаю', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Знаю', exact: true })).toBeHidden()
  await expect(card).toBeVisible()
})

test('switching types in the Learn menu keeps the session; «Заново» toast can be closed', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'big', 10)
  await page.goto('/#/deck/big/learn')
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  // The menu stays open between toggles.
  await page.getByRole('button', { name: 'Параметры' }).click()
  const toggle = (name: string) => page.getByRole('menuitemcheckbox', { name }).click()
  await toggle('Карточки')
  await toggle('Выбор из вариантов')
  await toggle('Письменный ответ')
  await expect(page.getByRole('button', { name: /Перевернуть карточку/ })).toBeVisible()
  await expect(page.getByText('Начали заново')).toBeHidden()

  // The last type cannot be removed, and the user is told why.
  await toggle('Карточки')
  await expect(page.getByText('Выберите хотя бы один тип')).toBeVisible()
  await expect(page.getByText('Выберите хотя бы один тип')).toBeHidden({ timeout: 10_000 })

  await page.getByRole('menuitem', { name: 'Начать заново' }).click()
  await expect(page.getByText('Начали заново')).toBeVisible()
  await page.locator('[aria-live]').getByRole('button', { name: 'Закрыть' }).click()
  await expect(page.getByText('Начали заново')).toBeHidden()
})

const savedResponse = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('flipwise')
      req.onsuccess = () => resolve(req.result)
    })
    const req = db.transaction('sessions').objectStore('sessions').get('big:learn')
    await new Promise((resolve) => {
      req.onsuccess = resolve
    })
    db.close()
    return req.result?.state.feedback?.response
  })

test('Learn keeps «Неверно» and «Мой ответ верный» across a reload', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 10)
  await page.goto('/#/deck/big/learn')
  await page.getByLabel('Выбор из вариантов').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Введите ответ' })
  await input.fill('zzz')
  await input.press('Enter')
  await expect.poll(() => savedResponse(page)).toBe('zzz')
  await page.reload()

  await expect(page.getByRole('status')).toHaveText('Неверно')
  await expect(input).toHaveValue('zzz')
  await page.getByRole('button', { name: 'Мой ответ верный' }).click()
  // The answer now counts: the round counter and its bar move together.
  const bar = page.getByRole('progressbar', { name: 'Раунд 1 · 1 из 7' })
  await expect(bar).toHaveAttribute('aria-valuenow', '14')
})

test('«Заучивание» of the hard words studies only them', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 30)
  await page.goto('/#/deck/big')
  await page
    .locator('section[aria-labelledby="hard-title"]')
    .getByRole('link', { name: 'Заучивание' })
    .click()
  // seedDeck makes every third card hard: 10 of 30.
  const hard = page.getByRole('radio', { name: 'Трудные 10' })
  await expect(hard).toBeChecked()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const prompt = page.locator('p[lang="en"]').first()
  await prompt.waitFor()
  expect(Number((await prompt.textContent())?.trim().split(' ').at(-1)) % 3).toBe(0)
  expect(await page.evaluate(() => localStorage.getItem('flipwise.study.scope'))).toBeNull()
})

for (const width of [375, 430]) {
  test(`the four-way scope filter fits a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openApp(page)
    await seedDeck(page, 'big', 30)
    await page.goto('/#/deck/big/learn')
    const group = page.getByRole('radiogroup', { name: 'Карточки' })
    await group.waitFor()
    // scrollWidth misses labels that overflow a flex-1 segment, so compare each label's text.
    const clipped = await group.locator('label').evaluateAll(
      (labels) =>
        labels.filter((l) => {
          const range = document.createRange()
          range.selectNodeContents(l)
          return range.getBoundingClientRect().width > l.clientWidth
        }).length,
    )
    expect(clipped).toBe(0)
  })
}

test('a long option does not push the question under the bar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openApp(page)
  await seedDeck(page, 'long', 4)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('flipwise')
        req.onsuccess = () => {
          const tx = req.result.transaction('cards', 'readwrite')
          const store = tx.objectStore('cards')
          store.get('long0').onsuccess = (e) => {
            const card = (e.target as IDBRequest).result
            store.put({ ...card, definition: `${'д'.repeat(110)} ${'д'.repeat(109)}` })
          }
          tx.oncomplete = () => resolve()
        }
      }),
  )
  await page.reload()
  await page.goto('/#/deck/long/learn')
  await page.getByLabel('Письменный ответ').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const options = page.locator('fieldset button')
  await options.first().waitFor()
  await page.waitForTimeout(600)
  for (let i = 0; i < 4; i++) await expect(options.nth(i)).toBeInViewport({ ratio: 1 })
  const tops = () =>
    options.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
  const before = await tops()
  // Card 0 has the long definition; the others are «перевод слова N». Click the shortest wrong one.
  const prompt = (await page.locator('p[lang="en"]').first().textContent())?.trim() ?? ''
  const n = prompt.split(' ').at(-1)
  const texts = (await options.allTextContents()).map((x) => x.trim())
  const right = texts.find((x) => (n === '0' ? x.length > 200 : x.endsWith(`перевод слова ${n}`)))
  const wrongIdx = texts.indexOf(
    texts.filter((x) => x !== right).sort((x, y) => x.length - y.length)[0] ?? '',
  )
  await options.nth(wrongIdx).click()
  await expect(page.getByRole('status')).toHaveText('Неверно')
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  expect(await tops()).toEqual(before)
})

// All four are long, so the right answer is too, whatever the shuffle picked.
test('long options: the ✓/✕ marks rewrap nothing, the picked meaning fits', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openApp(page)
  await seedDeck(page, 'long', 4)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('flipwise')
        req.onsuccess = () => {
          const tx = req.result.transaction('cards', 'readwrite')
          const store = tx.objectStore('cards')
          for (let i = 0; i < 4; i++) {
            store.get(`long${i}`).onsuccess = (e) => {
              const card = (e.target as IDBRequest).result
              const definition = `${'д'.repeat(110)} ${'д'.repeat(108)}${i}`
              store.put({ ...card, definition })
            }
          }
          tx.oncomplete = () => resolve()
        }
      }),
  )
  await page.reload()
  await page.goto('/#/deck/long/learn')
  await page.getByLabel('Письменный ответ').uncheck()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  const options = page.locator('fieldset button')
  await options.first().waitFor()
  await page.waitForTimeout(600)
  const heights = () =>
    options.evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetHeight))
  const before = await heights()
  const n = (await page.locator('p[lang="en"]').first().textContent())?.trim().split(' ').at(-1)
  const texts = (await options.allTextContents()).map((x) => x.trim())
  await options.nth(texts.findIndex((x) => !x.endsWith(String(n)))).click()
  await expect(page.locator('fieldset button svg').first()).toBeVisible()
  await page.waitForTimeout(600)
  expect(await heights()).toEqual(before)
  const box = (await page.locator('p.line-clamp-2').boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
})
