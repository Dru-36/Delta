import { expect, test, type Page } from '@playwright/test'
import { seedFightHistory } from './gameSeed'

/*
 * The Record tab: a report card for the week and month, the year in pixels for Year and All time.
 * The clock is pinned to a Thursday afternoon (17 Dec 2026, before the review window), so the week
 * holds four won days and the seeded 40 days of verdicts (36 won, 3 lost, 1 paused) fall in 2026.
 */

const NOW = '2026-12-17T15:00:00'

async function chooseLook(page: Page, look: string) {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Record' }).getByRole('link', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW))
  await seedFightHistory(page)
})

test('the report card for the week and month, the year in pixels, in Lab', async ({ page }) => {
  await page.goto('/record')
  await expect(page.getByRole('heading', { level: 1, name: 'Record' })).toBeAttached()
  await expect(tab(page, 'Week')).toHaveAttribute('aria-current', 'page')

  const card = page.getByRole('region', { name: 'Report card' })
  await expect(card).toContainText('13 – 17 Dec, against the same days last week')
  const head = card.getByTestId('record-headline')
  await expect(head).toContainText('4')
  await expect(head).toContainText('of 4')
  await expect(head).toContainText('days won · same as last week')
  await expect(card).not.toContainText('2026-12')

  const areas = card.getByRole('list', { name: 'Areas' })
  await expect(areas.getByRole('listitem')).toHaveCount(5)
  const sleep = areas.getByRole('listitem', { name: 'Sleep, avg' })
  await expect(sleep).toContainText('7:12')
  // Sleep was logged across three of the six weeks: a line. No workouts at all: no line.
  await expect(sleep.getByRole('img', { name: 'Sleep, avg, last 6 weeks' })).toBeVisible()
  await expect(areas.getByRole('listitem', { name: 'Workouts' }).getByRole('img')).toHaveCount(0)

  // Month: the same report card against last month.
  await tab(page, 'Month').click()
  await expect(page).toHaveURL(/range=month/)
  await expect(tab(page, 'Month')).toHaveAttribute('aria-current', 'page')
  await expect(card).toContainText('1 – 17 Dec, against the same days last month')
  await expect(card.getByTestId('record-headline')).toContainText('days won')

  // Year: every day a square.
  await tab(page, 'Year').click()
  await expect(card).toHaveCount(0)
  const year = page.getByRole('region', { name: 'Year in pixels' })
  await expect(year).toContainText('2026')
  await expect(year.getByTestId('record-headline')).toContainText('36')
  await expect(year.getByTestId('record-headline')).toContainText('days won · 92%')
  await expect(year).toContainText('best run 14')
  await expect(year).toContainText('now 6 in a row')
  await expect(
    year.getByRole('img', { name: '2026: 36 days won, 3 lost, 1 paused or nothing due' }),
  ).toBeVisible()
  await expect(year.getByText('Sleep, avg')).toBeVisible()

  // All time starts at the first recorded day.
  await tab(page, 'All time').click()
  await expect(year).toContainText('Since Nov 2026')
  await expect(year.getByRole('img', { name: /^Since Nov 2026: 36 days won/ })).toBeVisible()

  // The rest of the tab stays: the weekly review, why days were lost, and the ways deeper.
  await expect(page.getByRole('region', { name: 'Weekly review' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Why days were lost' })).toBeVisible()
  const deeper = page.getByRole('region', { name: 'Go deeper' })
  await deeper.getByRole('button', { name: /Days and reviews/ }).click()
  await expect(page.getByRole('region', { name: 'Days and reviews' })).toBeVisible()
  await expect(deeper.getByRole('link', { name: /Trophies/ })).toHaveCount(0)

  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(wide).toBe(false)
})

// The game looks add their trophy room to the ways deeper; the others have none.
const TROPHY_ROOMS = [
  ['Your body', null],
  ['One number', null],
  ['Roadwork', /The dojo wall/],
  ['The Chase', /Honours board/],
] as const

for (const [look, room] of TROPHY_ROOMS) {
  test(`the report card and the year in pixels in ${look}`, async ({ page }) => {
    await chooseLook(page, look)
    await page.goto('/record')
    await expect(
      page.getByRole('region', { name: 'Report card' }).getByTestId('record-headline'),
    ).toContainText('days won')
    await tab(page, 'Year').click()
    await expect(
      page.getByRole('img', { name: '2026: 36 days won, 3 lost, 1 paused or nothing due' }),
    ).toBeVisible()
    // The game look's trophy room is one of the ways deeper.
    const deeper = page.getByRole('region', { name: 'Go deeper' })
    await expect(deeper.getByRole('button', { name: /Days and reviews/ })).toBeVisible()
    if (room) await expect(deeper.getByRole('link', { name: room })).toBeVisible()
    else
      await expect(
        deeper.getByRole('link', { name: /Trophies|The dojo wall|Honours board/ }),
      ).toHaveCount(0)
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(wide).toBe(false)
  })
}
