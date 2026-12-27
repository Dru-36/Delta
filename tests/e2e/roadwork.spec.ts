import { expect, test, type Page } from '@playwright/test'
import { addHabit, seedFightHistory, shot } from './gameSeed'

/*
 * Roadwork, the dojo look, and the game layer under it. Every number here comes from synthetic rows
 * seeded into this browser's own database; nothing touches real data.
 */

async function chooseLook(page: Page, look: 'Roadwork' | 'Lab') {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

test('the look switches between Lab and Roadwork, and Roadwork is always light', async ({
  page,
}) => {
  await page.goto('/settings')
  const html = page.locator('html')
  await expect(html).not.toHaveAttribute('data-look', /.+/)
  await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible()

  await chooseLook(page, 'Roadwork')
  await expect(html).toHaveAttribute('data-look', 'roadwork')
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('group', { name: 'Theme' })).toHaveCount(0)
  await expect(page.getByText('Roadwork is ink on paper, so it is always light')).toBeVisible()

  // Kept across a reload, before first paint.
  await page.reload()
  await expect(html).toHaveAttribute('data-look', 'roadwork')
  await expect(html).toHaveAttribute('data-theme', 'light')

  await chooseLook(page, 'Lab')
  await expect(html).not.toHaveAttribute('data-look', /.+/)
  // The suite runs with a dark colour scheme: Lab follows it again.
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible()
})

test('Lab Today keeps its verdict band and words', async ({ page }) => {
  await seedFightHistory(page)
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Day verdict' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Today’s practice' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Won-day run 6, best 14/ })).toBeVisible()
  await expect(page.getByText('This week’s practice')).toHaveCount(0)
})

test('Roadwork Today: the belt, the practice card, the week’s practice and rank', async ({
  page,
}, info) => {
  // Before the evening review window, whatever time the suite runs.
  await page.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0)))
  await seedFightHistory(page)
  await chooseLook(page, 'Roadwork')
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Today’s practice' })
  await expect(card).toBeVisible()
  await expect(card.getByText('Two left', { exact: true })).toBeVisible()
  await expect(card.getByText('10k steps and Protein 145 g')).toBeVisible()
  // The tile has no habit rows: they are in the sheet it opens.
  await expect(card.getByText('Gym', { exact: true })).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Review' })).toBeDisabled()
  await expect(page.getByRole('link', { name: 'Undefeated 6 days, best 14' })).toBeVisible()
  const practice = page.getByRole('region', { name: 'This week’s practice' })
  await expect(practice).toContainText('Protein 145 g on 4 of 7 days')
  await expect(page.getByRole('link', { name: /^Rank: Black belt\./ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Training', exact: true })).toBeVisible()
  // Nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.evaluate(() => document.fonts.ready)
  await shot(page, 'roadwork-shots', 'roadwork-today', info.project.use.viewport?.width ?? 0)
  await card.getByRole('button', { name: "Open today's habits" }).click()
  const sheet = page.getByRole('dialog', { name: 'Today’s practice' })
  await expect(sheet.getByText('Gym', { exact: true })).toBeVisible()
  await expect(sheet.getByText('Done', { exact: true })).toHaveCount(2)
  await expect(sheet.getByText('To do', { exact: true })).toHaveCount(2)
  await shot(page, 'roadwork-shots', 'roadwork-sheet', info.project.use.viewport?.width ?? 0)
})

test('the win moment shows once, when the last habit is done', async ({ page }, info) => {
  await chooseLook(page, 'Roadwork')
  await addHabit(page, 'Stretch')
  await page.getByRole('button', { name: 'Stretch, mark done' }).click()

  const win = page.getByRole('dialog', { name: /Ippon/ })
  await expect(win).toBeVisible()
  await expect(win.getByText('Full point. 1 day undefeated.')).toBeVisible()
  await expect(win.getByText('Your longest run yet.')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await shot(page, 'roadwork-shots', 'roadwork-win', info.project.use.viewport?.width ?? 0)
  await win.getByRole('button', { name: 'Bow out' }).click()
  await expect(win).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('tab', { name: 'Habits', selected: true })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Today’s practice' })).toContainText('Ippon.')
  await expect(page.getByRole('dialog', { name: /Ippon/ })).toHaveCount(0)
})

test('the trophy room: ladder, belts, season and badges', async ({ page }, info) => {
  await seedFightHistory(page)
  await chooseLook(page, 'Roadwork')
  await page.goto('/record')
  await page.getByRole('link', { name: /The dojo wall/ }).click()
  await expect(page.getByRole('heading', { name: 'The dojo wall' })).toBeVisible()
  const ladder = page.getByRole('region', { name: 'Career ladder' })
  await expect(ladder).toContainText('Your belts. 36 won days')
  await expect(ladder.locator('[aria-current="step"]')).toContainText('Black belt')
  await expect(ladder).toContainText('75 · 39 to go')
  const belts = page.getByRole('region', { name: 'Belts' })
  await expect(belts).toContainText('best 14')
  await expect(belts.getByLabel('14 days undefeated: earned')).toBeVisible()
  await expect(belts.getByLabel('30 days undefeated: not yet')).toBeVisible()
  const badges = page.getByRole('region', { name: 'Badges' })
  await expect(badges).toContainText(/Badges, \d+ of 9/)
  await expect(badges.getByText('Seven falls, eight rises, earned')).toBeAttached()
  await expect(badges.getByText('Early bird, earned')).toBeAttached()
  await expect(badges.getByText('Perfect week, earned')).toBeAttached()
  await expect(page.getByRole('region', { name: 'Season' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await shot(page, 'roadwork-shots', 'roadwork-trophy', info.project.use.viewport?.width ?? 0)
})
