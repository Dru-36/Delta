import { expect, test } from '@playwright/test'

async function addHabit(page: import('@playwright/test').Page, name: string) {
  await page.goto('/habits')
  await page.getByRole('link', { name: 'Add habit' }).first().click()
  await page.getByLabel('Name').fill(name)
  await page.getByRole('button', { name: 'Every day' }).click()
  await page.getByRole('button', { name: 'Save habit' }).click()
  await expect(page.getByRole('button', { name: `${name}, mark done` })).toBeVisible()
}

test('the review before the review hour says when it opens', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T10:00:00'))
  await page.goto('/review')
  await expect(page.getByText('The review opens at 20:00.')).toBeVisible()
})

test('mark a habit missed, give the day a reason, and the day is lost', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T21:00:00'))
  await addHabit(page, 'Stretch')

  await page.goto('/')
  await page.getByRole('link', { name: 'Review · 1 need you' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Close the day' })).toBeVisible()

  const close = page.getByRole('button', { name: /to decide|Close the day/ })
  await expect(close).toBeDisabled()
  await page.getByRole('button', { name: 'Stretch, missed' }).click()
  // A reason is optional: the day can close at once.
  await expect(close).toBeEnabled()
  await page.getByRole('button', { name: 'More…' }).click()
  await page
    .getByRole('group', { name: 'All reasons' })
    .getByRole('button', { name: 'Forgot' })
    .click()
  await expect(page.getByTestId('review-sentence')).toHaveText('Missed Stretch because I forgot.')
  await close.click()

  const stamp = page.getByRole('region', { name: 'Day verdict' })
  await expect(stamp.getByText('Day lost')).toBeVisible()
  await expect(stamp).toContainText('0 of 1 done')
  await expect(stamp).toContainText('Top reason: Me › forgot')
})

test('marking a habit done late wins the day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T21:00:00'))
  await addHabit(page, 'Read')
  await page.goto('/review')
  await page.getByRole('button', { name: 'Read, done' }).click()
  await page.getByRole('button', { name: 'Close the day', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Day verdict' }).getByText('Day won')).toBeVisible()
})
