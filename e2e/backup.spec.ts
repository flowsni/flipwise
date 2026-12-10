import { expect, type Page, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

const deck = (id: string) => ({
  id,
  title: `Imported ${id}`,
  termLang: 'en',
  defLang: 'ru',
  level: 'A1',
  createdAt: 1,
  updatedAt: 1,
})
const backup = (ids: string[]) => ({
  app: 'flipwise',
  version: 1,
  exportedAt: 1,
  decks: ids.map(deck),
  cards: ids.map((id) => ({
    id: `${id}-card`,
    deckId: id,
    term: id,
    definition: id,
    position: 0,
    createdAt: 1,
    updatedAt: 1,
  })),
  progress: [],
})

async function pickBackup(page: Page, ids: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Импорт из файла' }).click()
  await (await chooser).setFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup(ids))),
  })
}

async function selectBackup(page: Page, ids: string[]) {
  await pickBackup(page, ids)
  await expect(page.getByText('Как импортировать?')).toBeVisible()
}

/** Removes every deck, demo included, and waits for the empty home. */
async function emptyHome(page: Page) {
  await openApp(page)
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('flipwise')
      request.onsuccess = () => resolve(request.result)
    })
    const tx = db.transaction(['decks', 'cards', 'progress', 'sessions'], 'readwrite')
    for (const name of tx.objectStoreNames) tx.objectStore(name).clear()
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve()
    })
    db.close()
  })
  await page.reload()
  await expect(page.getByText('Здесь пока пусто')).toBeVisible()
}

test('the empty home imports a backup at once, without the question', async ({ page }) => {
  await emptyHome(page)
  await pickBackup(page, ['new'])
  await expect(page.locator('main a[href="#/deck/new"]')).toBeVisible()
  await expect(page.getByText('Как импортировать?')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the empty home opens the editor with the text import sheet', async ({ page }) => {
  await emptyHome(page)
  await page.getByRole('button', { name: 'Импорт текста' }).click()
  await expect(page).toHaveURL(/#\/new$/)
  await expect(page.getByRole('dialog', { name: 'Импорт текста' })).toBeVisible()
})

async function deckIds(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('flipwise')
      request.onsuccess = () => resolve(request.result)
    })
    const result = await new Promise<IDBValidKey[]>((resolve) => {
      const request = db.transaction('decks').objectStore('decks').getAllKeys()
      request.onsuccess = () => resolve(request.result)
    })
    db.close()
    return result
  })
}

test('replacement from a deck goes home and offers a focused undo after the settings close', async ({
  page,
}) => {
  await openApp(page)
  await seedDeck(page, 'old', 2)
  const before = await deckIds(page)
  await page.locator('a[href="#/deck/old"]').click()
  await page.locator('[data-card="old0"] button[aria-label^="Примеры"]').click()
  await page.getByRole('button', { name: 'Открыть настройки' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await selectBackup(page, ['new'])
  await expect(
    page.getByText(`При замене будут удалены текущие наборы: ${before.length}.`),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Заменить всё' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('#root')).not.toHaveAttribute('inert')
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.locator('main a[href="#/deck/new"]')).toBeVisible()
  const undo = page.getByRole('button', { name: 'Отменить', exact: true })
  await expect(undo).toBeFocused()
  const toast = undo.locator('..')
  await toast.hover()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(5500)
  await expect(undo).toBeFocused()
  await undo.press('Tab')
  await page.waitForTimeout(5500)
  await expect(undo).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(undo).toBeFocused()
  await undo.press('Enter')
  await expect.poll(() => deckIds(page)).toEqual(before)
  await expect(page.locator('main a[href="#/deck/old"]')).toBeVisible()
  await expect(page.locator('main a[href="#/deck/new"]')).toHaveCount(0)
})

test('replacement rechecks the visible count after a write from a second tab', async ({
  page,
  context,
}) => {
  await openApp(page)
  const before = await deckIds(page)
  await page.getByRole('button', { name: 'Настройки', exact: true }).click()
  await selectBackup(page, ['new'])
  const other = await context.newPage()
  await openApp(other)
  await seedDeck(other, 'other', 1)
  await page.bringToFront()
  await page.getByRole('button', { name: 'Заменить всё' }).click()
  await expect(
    page.getByText(`При замене будут удалены текущие наборы: ${before.length + 1}.`),
  ).toBeVisible()
  expect(await deckIds(page)).toEqual([...before, 'other'].sort())
  await page.getByRole('button', { name: 'Заменить всё' }).click()
  await expect.poll(() => deckIds(page)).toEqual(['new'])
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('copying asks again when the conflicting IDs change at the same count in another tab', async ({
  page,
  context,
}) => {
  await openApp(page)
  await seedDeck(page, 'a', 1)
  await page.getByRole('button', { name: 'Настройки', exact: true }).click()
  await selectBackup(page, ['a', 'b'])
  await expect(page.getByText('Совпадающих наборов: 1.')).toBeVisible()
  const other = await context.newPage()
  await openApp(other)
  await other.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('flipwise')
      request.onsuccess = () => resolve(request.result)
    })
    const tx = db.transaction('decks', 'readwrite')
    const store = tx.objectStore('decks')
    const request = store.get('a')
    request.onsuccess = () => {
      store.delete('a')
      store.put({ ...request.result, id: 'b' })
    }
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve()
    })
    db.close()
  })
  const before = await deckIds(page)
  await page.bringToFront()
  await page.getByRole('button', { name: 'Добавить копии' }).click()
  await expect(
    page.getByText('Данные изменились. Проверьте предупреждение и выберите действие ещё раз.'),
  ).toBeVisible()
  expect(await deckIds(page)).toEqual(before)
  await expect(page.getByText('Совпадающих наборов: 1.')).toBeVisible()
  await page.getByRole('button', { name: 'Добавить копии' }).click()
  await expect(page.getByText('Импортировано: 2 набора')).toBeVisible()
  const after = await deckIds(page)
  expect(after.length).toBe(before.length + 2)
  expect(after).toContain('a')
  expect(after).toContain('b')
})

test('adding can skip all matching decks without creating copies', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'a', 1)
  const before = await deckIds(page)
  await page.getByRole('button', { name: 'Настройки', exact: true }).click()
  await selectBackup(page, ['a'])
  await page.getByRole('button', { name: 'Пропустить совпадающие' }).click()
  await expect(page.getByText('Новых наборов нет')).toBeVisible()
  expect(await deckIds(page)).toEqual(before)
})
