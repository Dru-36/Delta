import { expect, test } from '@playwright/test'
import { seedFightHistory } from './gameSeed'

test('with nothing to say about the day, a cold open shows only the logo and leaves', async ({
  page,
}) => {
  await page.goto('/?welcome')
  const launch = page.getByTestId('launch')
  await expect(launch).toBeVisible()
  await expect(launch).toHaveCount(0, { timeout: 2000 })
  await expect(page.getByTestId('launch-figure')).toHaveCount(0)
})

for (const look of ['lab', 'body', 'number', 'roadwork', 'chase'] as const) {
  test(`the opening shows the run and what is left today, then lifts off Today (${look})`, async ({
    page,
  }) => {
    await seedFightHistory(page)
    await page.evaluate((l) => localStorage.setItem('delta:look', l), look)
    await page.goto('/?welcome')
    const launch = page.getByTestId('launch')
    await expect(launch).toHaveAttribute('data-phase', 'day')
    await expect(page.getByTestId('launch-figure')).toHaveText(
      look === 'chase' ? /^\d+\*$/ : /^\d+$/,
    )
    await expect(launch).toContainText(/Good (morning|afternoon|evening)/)
    // Every line fits the phone: nothing is wider than the sheet or below its foot.
    const inside = await launch.evaluate((el) =>
      [...el.querySelectorAll('p')].every((p) => {
        const r = p.getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
      }),
    )
    expect(inside).toBe(true)
    await expect(launch).toHaveCount(0, { timeout: 2000 })
  })
}

test('a tap skips the opening and never reaches the screen under it', async ({ page }) => {
  await seedFightHistory(page)
  await page.goto('/?welcome')
  const launch = page.getByTestId('launch')
  await expect(launch).toBeVisible()
  const box = (await page.getByRole('link', { name: 'Settings', exact: true }).boundingBox())!
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(launch).toHaveCount(0, { timeout: 700 })
  await expect(page).toHaveURL(/\/\?welcome$/)
})

test('the opening is skipped under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?welcome')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await expect(page.getByTestId('launch')).toHaveCount(0)
})
