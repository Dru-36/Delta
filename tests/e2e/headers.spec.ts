import { expect, test } from '@playwright/test'
import { seedFightHistory } from './gameSeed'

/* A page's title keeps clear of its day stepper and of the screen's edge, in every look. */

for (const look of ['Lab', 'Your body', 'One number', 'Roadwork', 'The Chase'])
  test(`health titles clear the day stepper at 360px in ${look}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await seedFightHistory(page)
    await page.goto('/settings')
    await page
      .getByRole('group', { name: 'Look' })
      .getByRole('button', { name: new RegExp(`^${look}`) })
      .click()
    for (const path of [
      '/health/energy',
      '/health/sleep',
      '/health/recovery',
      '/health/strain',
      '/health/monitor',
      '/health/age',
      '/settings',
    ]) {
      await page.goto(path)
      const title = page.getByRole('heading', { level: 1 })
      await expect(title).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      // Across, the lettering itself, which is what ran out of its box; up and down, its line.
      const ink = await title.evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const { top, bottom } = el.getBoundingClientRect()
        return { right: range.getBoundingClientRect().right, top, bottom }
      })
      expect(ink.right, `${path} title`).toBeLessThanOrEqual(360 - 16 + 1)
      const stepper = page.getByRole('group', { name: /^(Day|Week)$/ })
      if ((await stepper.count()) === 0) continue
      const box = (await stepper.boundingBox())!
      expect(
        box.x >= ink.right || box.y >= ink.bottom - 1 || box.y + box.height <= ink.top,
        `${path} stepper`,
      ).toBe(true)
    }
  })
