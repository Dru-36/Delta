import { expect, test, type Page } from '@playwright/test'
import { addHabit, seedFightHistory, shot } from './gameSeed'

/*
 * The Chase, the cricket run-chase look, and the game layer under it. Every number here comes from
 * synthetic rows seeded into this browser's own database; nothing touches real data.
 */

const SHOTS = 'chase-shots'

async function chooseLook(page: Page, look: 'The Chase' | 'Lab') {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

/** One bank account and a Food category with a ₹31,000 plan, then ₹340 spent today. */
async function setUpMoney(page: Page) {
  await page.goto('/money')
  await page.getByRole('link', { name: 'Add an account' }).click()
  await page.getByLabel('Name').fill('HDFC savings')
  await page.getByLabel('Balance now').fill('50000')
  await page.getByRole('button', { name: 'Save account' }).click()
  await page.getByRole('link', { name: 'Add my own' }).click()
  await page.getByLabel('Name').fill('Food')
  await page.getByLabel('Plan for the month').fill('31000')
  await page.getByRole('button', { name: 'Save category' }).click()
  await expect(page.getByRole('region', { name: 'Left to spend this month' })).toBeVisible()
  await page.goto('/money/add')
  await page.getByLabel('One line: amount, what, how you paid').fill('340 swiggy lunch')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText('Swiggy lunch')
}

test('the look switches between Lab and The Chase, and The Chase is always dark', async ({
  page,
}) => {
  // The suite runs with a dark colour scheme: make Lab light first, so the forced dark is a change.
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Theme' })
    .getByRole('button', { name: /^Light/ })
    .click()
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')

  await chooseLook(page, 'The Chase')
  await expect(html).toHaveAttribute('data-look', 'chase')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('group', { name: 'Theme' })).toHaveCount(0)
  await expect(
    page.getByText('The Chase is a painted scoreboard, so it is always dark'),
  ).toBeVisible()
  // Staatliches, the scoreboard face, is loaded for this look only.
  await page.evaluate(() => document.fonts.ready)
  expect(
    await page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Staatliches'))),
  ).toBe(true)

  // Kept across a reload, before first paint.
  await page.reload()
  await expect(html).toHaveAttribute('data-look', 'chase')
  await expect(html).toHaveAttribute('data-theme', 'dark')

  await chooseLook(page, 'Lab')
  await expect(html).not.toHaveAttribute('data-look', /.+/)
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible()
})

test('The Chase Today: scoreboard, powerplay, rank and the required rate', async ({
  page,
}, info) => {
  // Before the evening review window, whatever time the suite runs.
  await page.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0)))
  await seedFightHistory(page)
  await chooseLook(page, 'The Chase')
  await setUpMoney(page)
  await page.goto('/')
  const board = page.getByRole('region', { name: 'The match' })
  await expect(board).toBeVisible()
  await expect(board.getByText('Target', { exact: true })).toBeVisible()
  await expect(board).toContainText(/Stumps at \d\d:00, .+ left/)
  await expect(board.getByText('Gym', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '6 not out, best 14' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Batting 6 not out. Best 14.' })).toBeVisible()
  const play = page.getByRole('region', { name: 'Powerplay, this week' })
  await expect(play).toContainText('Protein 145 g on 4 of 7 days')
  await expect(page.getByRole('link', { name: /^Rank: State side\./ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nets' })).toBeVisible()
  const money = page.getByRole('region', { name: 'Money' })
  await expect(money).toContainText('Required rate')
  await expect(money).toContainText('Current rate')
  await expect(money).toContainText(/left in/)
  // Nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.evaluate(() => document.fonts.ready)
  await shot(page, SHOTS, 'chase-today', info.project.use.viewport?.width ?? 0)
  await board.getByRole('button', { name: "Open today's habits" }).click()
  const sheet = page.getByRole('dialog', { name: 'The match' })
  await expect(sheet).toContainText(/2 needed · .+ left/)
  await expect(sheet.getByText('On the board', { exact: true })).toHaveCount(2)
  await expect(sheet.getByText('Needed', { exact: true })).toHaveCount(2)
  await expect(sheet.getByText('Gym', { exact: true })).toBeVisible()
  await shot(page, SHOTS, 'chase-sheet', info.project.use.viewport?.width ?? 0)
})

test('Lab Today is unchanged by The Chase being available', async ({ page }) => {
  await seedFightHistory(page)
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Day verdict' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'The match' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Powerplay, this week' })).toHaveCount(0)
})

test('the win moment shows once, when the last habit is done', async ({ page }, info) => {
  await chooseLook(page, 'The Chase')
  await addHabit(page, 'Stretch')
  await page.getByRole('button', { name: 'Stretch, mark done' }).click()

  const win = page.getByRole('dialog', { name: /Chased down/ })
  await expect(win).toBeVisible()
  // The board: a plate row each, read in words.
  const reading = (name: string) => win.locator('.ch-row', { hasText: name }).locator('dd .sr-only')
  await expect(reading('Target')).toHaveText('1')
  await expect(reading('Done')).toHaveText('1')
  await expect(reading('Need')).toHaveText('0')
  await expect(reading('not out')).toHaveText('1')
  await expect(win.getByText(/Target 1 reached/)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await shot(page, SHOTS, 'chase-win', info.project.use.viewport?.width ?? 0)
  await win.getByRole('button', { name: 'Draw stumps' }).click()
  await expect(win).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('tab', { name: 'Habits', selected: true })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'The match' })).toContainText('Chased down.')
  await expect(page.getByRole('dialog', { name: /Chased down/ })).toHaveCount(0)
})

test('the honours board: steps, milestones, ladder and badges', async ({ page }, info) => {
  await seedFightHistory(page)
  await chooseLook(page, 'The Chase')
  await page.goto('/record')
  await page.getByRole('link', { name: /Honours board/ }).click()
  await expect(page.getByRole('heading', { name: 'Honours board' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Steps' })).toContainText('13 of 13 at target')
  const belts = page.getByRole('region', { name: 'Belts' })
  await expect(belts).toContainText('best run 14')
  await expect(belts.getByLabel('14 not out: earned')).toBeVisible()
  await expect(belts.getByLabel('Fifty: not yet')).toBeVisible()
  const ladder = page.getByRole('region', { name: 'Career ladder' })
  await expect(ladder).toContainText('Career · 36 wins')
  await expect(ladder.locator('[aria-current="step"]')).toHaveAccessibleName(/^State side, 25/)
  await expect(ladder.locator('li').nth(2)).toHaveAccessibleName(/Test cap, 75, 39 to go/)
  const badges = page.getByRole('region', { name: 'Badges' })
  await expect(badges).toContainText(/Badges · \d+ of 9/)
  await expect(badges.getByText('Comeback, earned')).toBeAttached()
  await expect(badges.getByText('Early finish, earned')).toBeAttached()
  await expect(badges.getByText('Perfect week, earned')).toBeAttached()
  await expect(badges.getByText('Run Machine')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await shot(page, SHOTS, 'chase-trophy', info.project.use.viewport?.width ?? 0)
})
