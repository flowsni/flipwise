import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

const MP3 = readFileSync(new URL('./fixtures/silent.mp3', import.meta.url))
const SRC = 'https://upload.wikimedia.org/test/apple.mp3'

/** Mocks Commons: «apple» has a Lingua Libre recording, every other word has none. */
async function mockCommons(page: Page) {
  const hits = { api: 0, mp3: 0 }
  await page.route('https://commons.wikimedia.org/**', (route) => {
    hits.api++
    const url = decodeURIComponent(route.request().url())
    const title = 'File:LL-Q1860 (eng)-Tester-apple.wav'
    const pages = url.includes('intitle:"apple"')
      ? {
          1: {
            title,
            index: 1,
            videoinfo: [
              {
                descriptionurl: `https://commons.wikimedia.org/wiki/${title}`,
                derivatives: [{ src: SRC, type: 'audio/mpeg' }],
                extmetadata: {
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                  LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
                  Artist: { value: '<ul><li>Speaker: Tester</li></ul>' },
                },
              },
            ],
          },
        }
      : {}
    return route.fulfill({ json: { query: { pages } } })
  })
  await page.route('https://upload.wikimedia.org/**', (route) => {
    hits.mp3++
    return route.fulfill({ body: MP3, contentType: 'audio/mpeg' })
  })
  return hits
}

async function openDeck(page: Page, term: string) {
  await openApp(page)
  await seedDeck(page, 'speak', 1, term, 'Озвучка')
  await page.locator('main a[href="#/deck/speak"]').click()
}

test('the row has no speak button; ✨ opens the examples sheet', async ({ page }) => {
  await mockCommons(page)
  await openDeck(page, 'apple')
  const row = page.locator('#deck-cards li').first()
  await expect(row.locator('button[aria-label^="Озвучить"]')).toHaveCount(0)
  await expect(row.getByRole('button', { name: 'Озвучить «apple»' })).toBeVisible()
  await row.getByRole('button', { name: 'Примеры: apple' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('a tap on the term fetches the recording once, then plays it from the cache', async ({
  page,
}) => {
  const hits = await mockCommons(page)
  await openDeck(page, 'apple')
  const term = page.getByRole('button', { name: 'Озвучить «apple»' })
  await term.click()
  await expect.poll(() => hits.mp3).toBe(1)
  expect(hits.api).toBe(2) // the Lingua Libre search and the En-us title
  await expect(term).toHaveAttribute('data-state', 'idle', { timeout: 10_000 })
  await term.click()
  await expect(term).toHaveAttribute('data-state', 'idle', { timeout: 10_000 })
  await page.waitForTimeout(300)
  expect(hits).toEqual({ api: 2, mp3: 1 })

  await page.goBack()
  await page.getByRole('button', { name: 'Настройки' }).click()
  await page.getByText('Авторы записей (1)').click()
  await expect(page.getByText('Автор: Tester.')).toBeVisible()
})

test('nothing is sent to Commons with recordings turned off', async ({ page }) => {
  const hits = await mockCommons(page)
  await openApp(page)
  await page.evaluate(() => localStorage.setItem('flipwise.tts.recordings', 'false'))
  await seedDeck(page, 'speak', 1, 'apple', 'Озвучка')
  await page.locator('main a[href="#/deck/speak"]').click()
  const term = page.getByRole('button', { name: 'Озвучить «apple»' })
  await term.click()
  await page.waitForTimeout(500)
  expect(hits).toEqual({ api: 0, mp3: 0 })
})
