import { expect, test, type Page } from '@playwright/test'
import { seedFightHistory, shot } from './gameSeed'

/*
 * The Habits tab's focus cards and a habit's page, in each look. Every number comes from the synthetic
 * fight history (gameSeed.ts) seeded into this browser's own database; nothing touches real data.
 */

const SHOTS = 'habits-shots'
const LOOKS = [
  { look: 'Lab', file: 'lab', wonDays: 'Won days', unit: 'day streak', mark: '' },
  { look: 'Your body', file: 'body', wonDays: 'Won days', unit: 'day streak', mark: '' },
  { look: 'One number', file: 'number', wonDays: 'Won days', unit: 'day streak', mark: '' },
  { look: 'Roadwork', file: 'roadwork', wonDays: 'Days won', unit: 'days unbroken', mark: '' },
  { look: 'The Chase', file: 'chase', wonDays: 'Days chased down', unit: 'not out', mark: '*' },
] as const

async function chooseLook(page: Page, look: string) {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

for (const l of LOOKS) {
  test(`${l.look}: cards, today's list and a habit's page`, async ({ page }, info) => {
    const width = info.project.use.viewport?.width ?? 0
    await seedFightHistory(page)
    if (l.look !== 'Lab') await chooseLook(page, l.look)
    await page.goto('/habits')

    // The won-day run in a line: 6 in a row, best 14, 27 won in the last 30 days.
    const won = page.getByRole('region', { name: 'Won days' })
    await expect(won).toContainText(l.wonDays)
    await expect(won).toContainText(`6${l.mark}in a row`)
    await expect(won).toContainText('best 14')
    await expect(won).toContainText('27 of 30 days')

    // A card a habit, in order. Gym is done every day: its whole history is the streak.
    const cards = page.getByRole('region', { name: 'Habit cards' }).getByRole('article')
    await expect(cards).toHaveCount(4)
    const gym = cards.nth(0)
    await expect(gym).toContainText('Gym')
    await expect(gym).toContainText('30 of 30 days · best 41')
    await expect(gym).toContainText(`${l.unit} · personal best`)
    await expect(gym.getByRole('button', { name: 'Undo Gym' })).toBeVisible()
    // 10k steps: an amount, short of its target today, on a 5-day run under a best of 6.
    const steps = cards.nth(2)
    await expect(steps).toContainText('6204 of 10000 steps')
    await expect(steps).toContainText('best 6')
    await expect(steps.getByRole('button', { name: 'Log 10k steps amount' })).toBeVisible()
    await expect(
      page.getByRole('button', { name: `10k steps: 5${l.mark} ${l.unit}. Open details` }),
    ).toBeVisible()

    const list = page.getByRole('region', { name: 'Today' })
    await expect(list.getByRole('heading', { name: 'Today · 2 of 4' })).toBeVisible()
    await expect(
      list.getByRole('listitem').filter({ hasText: 'Gym' }).getByLabel('Streak 41'),
    ).toHaveText(`41${l.mark}`)

    // Nothing widens the screen.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    await page.evaluate(() => document.fonts.ready)
    await shot(page, SHOTS, `${l.file}-habits`, width)

    // The whole card opens the habit's page.
    await gym.getByRole('button', { name: /^Gym: 41/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Gym' })
    await expect(sheet.getByText('Every day', { exact: true })).toBeVisible()
    await expect(sheet.getByLabel('Streak 41')).toHaveText(`41${l.mark}`)
    await expect(sheet).toContainText(`${l.unit} · personal best`)
    await expect(sheet).toContainText('30/30')
    await expect(
      sheet.getByRole('img', { name: /^Last 16 weeks: \d+ of \d+ due days done/ }),
    ).toBeVisible()
    await expect(sheet.getByLabel('Runs, oldest first: 41')).toBeVisible()
    await expect(sheet.getByLabel('30 days: reached')).toBeVisible()
    await expect(sheet.getByLabel('66 days: next')).toBeVisible()
    await expect(sheet.getByText('25 more days to reach 66.')).toBeVisible()
    // Gym is done today: nothing to mark.
    await expect(sheet.getByRole('button', { name: 'Mark done today' })).toHaveCount(0)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    await shot(page, SHOTS, `${l.file}-detail`, width)
    await page.goBack()
    await expect(sheet).toHaveCount(0)

    // 10k steps has had several runs; the current one is the last bar.
    await list.getByRole('button', { name: '10k steps', exact: true }).click()
    const stepsSheet = page.getByRole('dialog', { name: '10k steps' })
    await expect(stepsSheet.getByText('Every day · 10000 steps')).toBeVisible()
    await expect(stepsSheet.getByLabel(/^Runs, oldest first: .*6, 6, 6, 6, 6, 5$/)).toBeVisible()
    await expect(stepsSheet.getByText('2 more days to reach 7.')).toBeVisible()
    await shot(page, SHOTS, `${l.file}-detail-runs`, width)
  })
}
