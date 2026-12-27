import { expect, test } from '@playwright/test'

// Friday 23 Oct 2026, with no habits: time off then only holds the workout streak.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-23T19:00:00'))
})

const DAY_OFF = { name: 'Rest or time off', exact: true } as const

test('resting today marks the strip; Undo returns to the start prompt', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Train today to start a streak')).toBeVisible()
  await page.getByRole('button', DAY_OFF).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  const off = page.getByRole('region', { name: 'Time off' })
  await expect(off).toContainText('Rest day')
  await expect(page.getByText('Training is on hold')).toBeVisible()
  await expect(page.getByRole('button', { name: /^F, .*, day off$/ })).toBeVisible()

  await off.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Train today to start a streak')).toBeVisible()
  await expect(page.getByRole('button', DAY_OFF)).toBeVisible()
})

test('a week allows two rest days, then says so', async ({ page }) => {
  await page.goto('/')
  for (const day of [/^F, 23 Oct/, /^W, 21 Oct/]) {
    await page.getByRole('button', { name: day }).click()
    await page.getByRole('button', DAY_OFF).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('region', { name: 'Time off' })).toBeVisible()
  }
  await page.getByRole('button', { name: /^T, 22 Oct/ }).click()
  await page.getByRole('button', DAY_OFF).click()
  await expect(page.getByRole('alert')).toContainText('Rest is 2 days a week at most')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('a day already closed can still be marked rest', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^M, 19 Oct/ }).click()
  await expect(page.getByRole('button', DAY_OFF)).toBeVisible() // four days ago: still open
  await page.getByRole('button', { name: 'Previous day' }).click()
  await page.getByRole('button', { name: 'Mark as rest day' }).click()
  await expect(page.getByText('Rest day', { exact: true })).toBeVisible()
})
