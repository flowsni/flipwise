import { expect, test } from '@playwright/test'
import { openApp, seedDeck } from './helpers'

// Timings at 4× CPU slowdown. Run with `npm run e2e:perf`; numbers depend on the machine, so
// the limits are loose and a failure means "look at it", not "it is certainly broken".
test.skip(({ browserName }) => browserName !== 'chromium', 'CPU throttling is a Chrome feature')
test.use({ serviceWorkers: 'block' }) // the worker installing would add long tasks of its own

/** Starts collecting long tasks; `longTasks()` returns their durations in ms. */
async function trackLongTasks(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __lt: number[] }
    w.__lt = []
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__lt.push(Math.round(e.duration))
    }).observe({ type: 'longtask' })
  })
  return () => page.evaluate(() => (window as unknown as { __lt: number[] }).__lt)
}

for (const count of [250, 600]) {
  test.describe(`${count}-card deck @perf`, () => {
    test.beforeEach(async ({ page }) => {
      await openApp(page)
      await seedDeck(page, 'big', count)
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    })

    test('starring a card has no long task', async ({ page }) => {
      await page.goto('/#/deck/big')
      await page.locator('#deck-cards li').first().waitFor()
      await page.waitForTimeout(800)
      const longTasks = await trackLongTasks(page)
      await page.locator('#deck-cards li button[aria-pressed]').first().click()
      await page.waitForTimeout(1200)
      expect(Math.max(0, ...(await longTasks()))).toBeLessThan(100)
    })

    test('typing in search has no long task per keystroke', async ({ page }) => {
      await page.goto('/#/search')
      await page.locator('input[type=search]').waitFor()
      await page.waitForTimeout(1000)
      const longTasks = await trackLongTasks(page)
      await page.locator('input[type=search]').pressSequentially('word number 4', { delay: 120 })
      await page.waitForTimeout(1200)
      expect(Math.max(0, ...(await longTasks()))).toBeLessThan(200)
    })
  })
}

test('opening a 250-card deck @perf', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 250)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto('/#/')
  await page.waitForTimeout(800)
  const ms = await page.evaluate(async () => {
    const t0 = performance.now()
    location.hash = '#/deck/big'
    await new Promise<void>((resolve) => {
      const id = setInterval(() => {
        if (document.querySelector('#deck-cards li')) {
          clearInterval(id)
          resolve()
        }
      }, 5)
    })
    return Math.round(performance.now() - t0)
  })
  console.log(`open 250-card deck @4x CPU: ${ms} ms`)
  expect(ms).toBeLessThan(500)
})

test('typing in a 250-card editor re-measures only the edited row @perf', async ({ page }) => {
  await openApp(page)
  await seedDeck(page, 'big', 250)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto('/#/deck/big/edit')
  const input = page.getByLabel('Термин 3', { exact: true })
  await input.waitFor()
  await input.click()
  await page.waitForTimeout(1000)
  await page.evaluate(() => {
    const w = window as unknown as { __rects: number }
    w.__rects = 0
    const orig = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function () {
      w.__rects++
      return orig.call(this)
    }
  })
  const longTasks = await trackLongTasks(page)
  await input.pressSequentially('abcdefghij', { delay: 100 })
  await page.waitForTimeout(800)
  const rects = await page.evaluate(() => (window as unknown as { __rects: number }).__rects)
  console.log(`editor: ${rects} getBoundingClientRect for 10 keystrokes`)
  expect(rects).toBeLessThanOrEqual(40)
  expect(Math.max(0, ...(await longTasks()))).toBeLessThan(50)

  // Moving to another row (Enter / Tab while entering cards) must not re-measure the list either.
  await page.evaluate(() => {
    ;(window as unknown as { __rects: number }).__rects = 0
  })
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.waitForTimeout(500)
  const onFocus = await page.evaluate(() => (window as unknown as { __rects: number }).__rects)
  console.log(`editor: ${onFocus} getBoundingClientRect moving to the next row`)
  expect(onFocus).toBeLessThanOrEqual(4)
})

test('matching on a 600-card deck @perf', async ({ browser, page }, testInfo) => {
  test.setTimeout(90_000)
  await openApp(page)
  await seedDeck(page, 'big', 600)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto('/#/deck/big/match')
  const tiles = page.locator('button[aria-pressed]')
  await page.getByRole('button', { name: 'Начать', exact: true }).waitFor()
  const profile = await page.evaluateHandle(() => {
    const down: number[] = []
    const up: number[] = []
    let clicks = 0
    const launches: number[] = []
    const state = () =>
      Array.from(document.querySelectorAll('button[aria-pressed]'))
        .map(
          (button) => `${button.getAttribute('aria-pressed')}:${button.hasAttribute('disabled')}`,
        )
        .join('|')
    // These are conservative frame bounds, not compositor presentation timestamps.
    // The trace screenshots allow checking the actual painted frames separately.
    const afterPaint = (start: number, ready: () => boolean, samples: number[]) => {
      const check = () => {
        if (ready()) requestAnimationFrame(() => samples.push(performance.now() - start))
        else requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    }
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      document.addEventListener(
        type,
        (event) => {
          const button = event.target instanceof Element && event.target.closest('button')
          if (!button) return
          if (button.hasAttribute('aria-pressed')) {
            performance.mark(`tile-${type}`, { startTime: event.timeStamp })
            if (type === 'pointerdown') {
              const border = button.dataset.perfBorder
              afterPaint(
                event.timeStamp,
                () => getComputedStyle(button).borderTopColor !== border,
                down,
              )
            } else if (type === 'pointerup') {
              const before = state()
              afterPaint(event.timeStamp, () => state() !== before, up)
            } else clicks++
          } else if (type === 'click') {
            const start = event.timeStamp
            const ready = () => {
              if (document.querySelector('button[aria-pressed]:enabled')) {
                // The second frame bounds the time when the new board first became visible.
                requestAnimationFrame(() => launches.push(Math.round(performance.now() - start)))
              } else {
                requestAnimationFrame(ready)
              }
            }
            requestAnimationFrame(ready)
          }
        },
        true,
      )
    }
    return () => {
      const p95 = (values: number[]) =>
        Math.round(values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]!)
      return {
        down: down.length,
        up: up.length,
        clicks,
        downP95: p95(down),
        upP95: p95(up),
        launches,
      }
    }
  })
  const traceEvents: unknown[] = []
  cdp.on('Tracing.dataCollected', ({ value }) => traceEvents.push(...value))
  await cdp.send('Tracing.start', {
    categories: 'devtools.timeline,blink.user_timing,disabled-by-default-devtools.screenshot',
  })
  const longTasks = await trackLongTasks(page)
  try {
    for (let round = 0; round < 7; round++) {
      await page.getByRole('button', { name: round ? 'Ещё раунд' : 'Начать', exact: true }).tap()
      await expect(tiles).toHaveCount(12)
      const labels = await tiles.allTextContents()
      const tap = async (text: string) => {
        const target = page.getByRole('button', { name: text, exact: true })
        await target.scrollIntoViewIfNeeded()
        const position = await target.evaluate((button) => {
          const { x, y, width, height } = button.getBoundingClientRect()
          const border = getComputedStyle(button).borderTopColor
          const center = { x: x + width / 2, y: y + height / 2 }
          if (document.elementFromPoint(center.x, center.y)?.closest('button') !== button)
            throw new Error('Touch target center is obscured')
          button.dataset.perfBorder = border
          return { ...center, border }
        })
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: position.x, y: position.y }],
        })
        const pressedBorder = await target.evaluate(
          (button) =>
            new Promise<string>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(getComputedStyle(button).borderTopColor)),
              )
            }),
        )
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        expect(pressedBorder).not.toBe(position.border)
      }
      const terms = labels
        .map((text) => text.trim())
        .filter((text) => text.startsWith('word number '))
      for (let i = 0; i < 2; i++) {
        await tap(terms[0]!)
        await tap(terms[1]!)
        await expect(page.getByRole('button', { name: terms[0]!, exact: true })).toHaveAttribute(
          'aria-pressed',
          'false',
        )
      }
      for (const term of terms) {
        await tap(term)
        await expect(page.getByRole('button', { name: term, exact: true })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        await tap(term.replace('word number ', 'перевод слова '))
      }
      await expect(page.getByRole('button', { name: 'Ещё раунд', exact: true })).toBeVisible()
    }
  } finally {
    const complete = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve))
    await cdp.send('Tracing.end')
    await complete
    await testInfo.attach('match-trace.json', {
      body: JSON.stringify({ traceEvents }),
      contentType: 'application/json',
    })
  }
  // The final sample is recorded on the following rAF, after the result has rendered.
  await expect
    .poll(async () => {
      const sample = await profile.evaluate((read) => read())
      return { down: sample.down, up: sample.up, clicks: sample.clicks }
    })
    .toEqual({ down: 112, up: 112, clicks: 112 })
  const metrics = await profile.evaluate((read) => read())
  console.log(
    'Frame bounds include the following rAF; trace screenshots are required for exact presentation. No missing samples are substituted.',
    `Chrome ${browser.version()}, Pixel 7 emulation, 4× CPU`,
    metrics,
    'long tasks (ms):',
    await longTasks(),
  )
  expect(metrics.down).toBe(112)
  expect(metrics.up).toBe(metrics.down)
  expect(metrics.clicks).toBe(metrics.down)
  expect(metrics.launches).toHaveLength(7)
  expect(metrics.downP95).toBeLessThanOrEqual(100)
  expect(metrics.upP95).toBeLessThanOrEqual(100)
})
