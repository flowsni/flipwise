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

test('the segment highlight slides behind the text and follows its own control', async ({
  page,
}) => {
  await openApp(page)
  await page.goto('/#/new')
  await page.getByRole('button', { name: 'Импорт текста' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('transform', 'none')

  // Every frame: is the first label's centre covered, and is each highlight on its group's row?
  const watch = () =>
    page.evaluate(() => {
      const w = window as unknown as { __covered: number; __off: number; __raf: number }
      cancelAnimationFrame(w.__raf)
      w.__covered = 0
      w.__off = 0
      const tick = () => {
        const groups = [...document.querySelectorAll('[role="dialog"] [role="radiogroup"]')]
        const first = groups[0]!.querySelector('label')!.getBoundingClientRect()
        const hit = document.elementFromPoint(first.x + first.width / 2, first.y + first.height / 2)
        if (hit?.matches('span[aria-hidden]')) w.__covered++
        for (const g of groups) {
          const light = g.querySelector('span[aria-hidden]')!.getBoundingClientRect()
          const label = g.querySelector('input:checked')!.parentElement!.getBoundingClientRect()
          w.__off = Math.max(w.__off, Math.abs(light.y - label.y))
        }
        w.__raf = requestAnimationFrame(tick)
      }
      tick()
    })
  const seen = () =>
    page.evaluate(() => {
      const w = window as unknown as { __covered: number; __off: number }
      return { covered: w.__covered, off: w.__off }
    })

  const group = dialog.getByRole('radiogroup').first()
  await watch()
  // «Своё» opens a field, which pushes the second control down.
  await group.getByText('Своё', { exact: true }).click()
  await page.waitForTimeout(600)
  expect((await seen()).covered).toBe(0)
  expect((await seen()).off).toBeLessThan(1)
})
