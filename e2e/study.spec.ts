import { expect, type Locator, type Page, test } from '@playwright/test'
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

for (const startAgain of [false, true]) {
  test(`«Заново» can be undone from ${startAgain ? 'a new test' : 'setup'}`, async ({ page }) => {
    await openApp(page)
    await seedDeck(page, 'big', 20)
    await startWrittenTest(page)
    const first = testQuestion(page, 1, 20)
    const second = testQuestion(page, 2, 20)
    const firstPrompt = await first.locator('p[lang="en"]').textContent()
    await first.getByRole('textbox').fill('раньше')
    await page.goto('/#/deck/big')
    await page.getByRole('link', { name: 'Начать тест заново' }).click()
    await expect(page.getByRole('heading', { name: 'Тест', exact: true })).toBeVisible()
    if (startAgain) {
      await page.getByRole('button', { name: 'Начать', exact: true }).click()
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
      await page.getByRole('button', { name: 'Завершить тест' }).click()
      await expect(page.getByRole('dialog', { name: 'Без ответа: 20' })).toBeVisible()
    }
    await page.getByRole('button', { name: 'Отменить' }).click()
    await expect(first.getByRole('textbox')).toHaveValue('раньше')
    await expect(first.locator('p[lang="en"]')).toHaveText(firstPrompt ?? '')
    await expect(second).toBeFocused()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Без ответа: 19' })).toBeAttached()
    await expect(page.getByRole('button', { name: 'Завершить тест' })).toBeAttached()
  })
}

test('skips do not touch card progress or count as mistakes', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 10)
  await startWrittenTest(page)
  const question = (n: number) =>
    page.locator('form fieldset').filter({
      has: page.getByText(`word number ${n}`, { exact: true }),
    })
  const before = await readProgress(page)
  expect(before.big0).toBeDefined()
  expect(before.big1).toBeUndefined()
  const prompts = await page.locator('form fieldset p[lang="en"]').allTextContents()
  await question(1).getByRole('textbox').fill('   ')
  await question(2).getByRole('textbox').fill('перевод слова 2')
  await question(3).getByRole('textbox').fill('перевдо слова 3')
  await question(4).getByRole('textbox').fill('zzz')
  await page.getByRole('button', { name: 'Завершить тест' }).click()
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
  await expect(page.locator('form fieldset p[lang="en"]')).toHaveText(['word number 4'])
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
  const submit = page.getByRole('button', { name: 'Завершить тест' })
  const confirmation = page.getByRole('dialog', { name: 'Без ответа: 6' })
  await submit.click()
  await expect(confirmation).toBeVisible()
  await expect(
    confirmation.getByText('Итоговый процент учитывает все вопросы, включая пропущенные.'),
  ).toBeVisible()
  await expect(confirmation.getByRole('button', { name: 'Ответить на вопросы' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(confirmation).toBeHidden()
  await expect(submit).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Результат' })).toBeHidden()
  await submit.click()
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
  const blank = page.getByRole('radio', { name: 'пустая сторона', exact: true })
  await page.getByText('пустая сторона', { exact: true }).click()
  await expect(blank).toBeChecked()
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await page.getByRole('link', { name: 'Продолжить', exact: true }).click()
  await expect(blank).toBeChecked()
  await expect(page.getByRole('button', { name: 'Без ответа: 1' })).toBeVisible()
  await page
    .locator('form fieldset')
    .filter({ hasText: 'word number 1' })
    .getByText('перевод слова 1', { exact: true })
    .click()
  await page.getByRole('button', { name: 'Завершить тест' }).click()
  await expect(page.getByText('2 из 2 верно')).toBeVisible()
  await expect(page.getByText('пустая сторона', { exact: true })).toBeVisible()
})

test('jumping to the last unanswered question leaves no extra space under the form', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openApp(page)
  await seedDeck(page, 'big', 6)
  await startWrittenTest(page)
  for (let position = 1; position < 6; position++) {
    await testQuestion(page, position, 6).getByRole('textbox').fill('ответ')
  }
  const counter = page.getByRole('button', { name: 'Без ответа: 1' })
  const last = testQuestion(page, 6, 6)
  const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight)
  const originalHeight = await pageHeight()
  await counter.click()
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ ratio: 1 })
  expect(await pageHeight()).toBe(originalHeight)

  await last.getByRole('textbox').fill('ответ')
  await expect(counter).toBeHidden()
  const submit = page.getByRole('button', { name: 'Завершить тест' })
  const footerGap = await submit.evaluate(
    (el) => document.documentElement.scrollHeight - (el.getBoundingClientRect().bottom + scrollY),
  )
  expect(footerGap).toBeLessThanOrEqual(34)
})

test('resuming and returning from confirmation focus the first tall unanswered question below the header', async ({
  page,
}) => {
  const expectQuestionBelowHeader = async (group: Locator) => {
    await expect(group).toBeFocused()
    await expect
      .poll(() =>
        group.evaluate((el) => {
          const { top, height } = el.getBoundingClientRect()
          const barBottom = document.querySelector('header')!.getBoundingClientRect().bottom
          return height > window.innerHeight - barBottom && Math.abs(top - barBottom) <= 2
        }),
      )
      .toBe(true)
  }

  await page.setViewportSize({ width: 375, height: 600 })
  await openApp(page)
  await seedDeck(page, 'big', 20, 'A long prompt to practice reading. '.repeat(24).trim())
  await startWrittenTest(page)
  const first = testQuestion(page, 1, 20)
  const second = testQuestion(page, 2, 20)
  const third = testQuestion(page, 3, 20)
  await first.getByRole('textbox').fill('сохранённый ответ')
  await page.goto('/#/deck/big')
  await page.getByRole('link', { name: 'Продолжить', exact: true }).click()
  await expect(first.getByRole('textbox')).toHaveValue('сохранённый ответ')
  await expectQuestionBelowHeader(second)

  await second.getByRole('textbox').fill('ещё ответ')
  await page.getByRole('button', { name: 'Завершить тест' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Без ответа: 18' })
  await confirmation.getByRole('button', { name: 'Ответить на вопросы' }).click()
  await expect(confirmation).toBeHidden()
  await expect(page.getByRole('button', { name: 'Завершить тест' })).toBeAttached()
  await expectQuestionBelowHeader(third)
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
