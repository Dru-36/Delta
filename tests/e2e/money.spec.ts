import { expect, test, type Page } from '@playwright/test'

/** First run: one bank account and a Food category with a ₹31,000 plan. */
async function setUp(page: Page) {
  await page.goto('/money')
  await expect(page.getByRole('heading', { level: 1, name: 'Money' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Set up money' })).toBeVisible()

  await page.getByRole('link', { name: 'Add an account' }).click()
  await page.getByLabel('Name').fill('HDFC savings')
  await page.getByLabel('Balance now').fill('50000')
  await page.getByRole('button', { name: 'Save account' }).click()

  await page.getByRole('link', { name: 'Add my own' }).click()
  await page.getByLabel('Name').fill('Food')
  await page.getByLabel('Plan for the month').fill('31000')
  await page.getByRole('button', { name: 'Save category' }).click()
  await expect(page.getByRole('region', { name: 'Left to spend this month' })).toBeVisible()
}

test('add an account and a category, log "340 swiggy lunch", see it in recent', async ({
  page,
}) => {
  await setUp(page)
  const month = page.getByRole('region', { name: 'Left to spend this month' })
  await expect(month).toContainText('Left this month')
  await expect(month).toContainText('₹31,000')
  const tabs = page.getByRole('navigation', { name: 'Money' })
  await expect(tabs.getByRole('link', { name: 'This month' })).toHaveAttribute(
    'aria-current',
    'page',
  )

  await page.getByRole('link', { name: 'Add entry' }).click()
  await page.getByLabel('One line: amount, what, how you paid').fill('340 swiggy lunch')
  const read = page.getByRole('region', { name: 'What Delta understood' })
  await expect(read).toContainText('₹340')
  await expect(read.getByRole('button', { name: 'Food', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const recent = page.getByRole('region', { name: 'Recent' })
  await expect(recent).toContainText('Swiggy lunch')
  await expect(recent).toContainText('−₹340')
  await expect(recent).toContainText('Food · HDFC savings')
  await expect(recent).toContainText('Today')
  await expect(month).toContainText('₹30,660')
  await expect(page.getByRole('link', { name: /^Food, 1% spent/ })).toContainText('₹30,660 left')

  // Net worth is one line that opens the Accounts tab.
  const worth = page.getByRole('region', { name: 'Net worth' })
  await expect(worth).toContainText('₹49,660')
  await worth.getByRole('link').click()
  await expect(tabs.getByRole('link', { name: 'Accounts' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('region', { name: 'Accounts' })).toContainText('HDFC savings')
  await tabs.getByRole('link', { name: 'All entries' }).click()
  await expect(page.getByText('Swiggy lunch')).toBeVisible()
  await tabs.getByRole('link', { name: 'This month' }).click()

  // The entry opens for editing, and a delete can be undone.
  await recent.getByRole('link', { name: /Swiggy lunch/ }).click()
  await expect(page.getByRole('heading', { name: 'Edit entry' })).toBeVisible()
})

test('Today shows what is safe to spend once money is set up', async ({ page }) => {
  await setUp(page)
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Money' })
  await expect(card).toContainText('Safe to spend today')
  const before = await card.locator('.figure').first().textContent()
  await page.goto('/money/add')
  await page.getByLabel('One line: amount, what, how you paid').fill('340 swiggy lunch')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText('Swiggy lunch')
  await page.goto('/')
  await expect(card).toContainText('Spent today')
  await expect(card).toContainText('₹340')
  await expect(card.locator('.figure').first()).not.toHaveText(before ?? '')
})
