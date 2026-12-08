import { expect, test } from '@playwright/test'
import { openApp } from './helpers'

test('a sheet slides up without overshooting its resting place', async ({ page }) => {
  await openApp(page)
  await page.evaluate(() => {
    const w = window as unknown as { __bottoms: number[] }
    w.__bottoms = []
    const tick = () => {
      const el = document.querySelector('[role="dialog"]')
      if (el) w.__bottoms.push(el.getBoundingClientRect().bottom)
      requestAnimationFrame(tick)
    }
    tick()
  })
  await page.getByRole('button', { name: 'Настройки' }).click()
  await expect(page.getByRole('dialog')).toHaveCSS('transform', 'none')
  const bottoms = await page.evaluate(
    () => (window as unknown as { __bottoms: number[] }).__bottoms,
  )
  const rest = bottoms.at(-1)!
  expect(bottoms.length).toBeGreaterThan(5)
  // Above the resting place = a gap under the sheet.
  expect(Math.min(...bottoms)).toBeGreaterThanOrEqual(rest - 0.5)
})
