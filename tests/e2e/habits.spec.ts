import { expect, test } from '@playwright/test'

test('add a habit, tick it, and Today calls the day won', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  // No habits yet: a prompt, not the band.
  await expect(page.getByText('Track habits to win days')).toBeVisible()

  await page.getByRole('link', { name: 'Habits', exact: true }).first().click()
  await expect(page.getByRole('tab', { name: 'Habits', selected: true })).toBeVisible()
  await page.getByRole('link', { name: 'Add habit' }).first().click()
  await page.getByLabel('Name').fill('Stretch')
  await page.getByRole('button', { name: 'Certain days' }).click()
  await page.getByRole('button', { name: 'Save habit' }).click()
  await expect(page.getByRole('alert')).toContainText('Pick at least one day')
  await page.getByRole('button', { name: 'Every day' }).click()
  await page.getByRole('button', { name: 'Save habit' }).click()

  // A card for the habit, and a row in today's list.
  const card = page.getByRole('article').filter({ hasText: 'Stretch' })
  await expect(card).toContainText('0 of 30 days · best 0')
  await expect(card).toContainText('day streak · a new run starts today')
  const todayList = page.getByRole('region', { name: 'Today' })
  await expect(todayList.getByRole('heading', { name: 'Today · 0 of 1' })).toBeVisible()
  await todayList.getByRole('button', { name: 'Stretch, mark done' }).click()
  // The last habit wins the day: Lab's win moment, once.
  const win = page.getByRole('dialog', { name: 'Day won' })
  await expect(win).toContainText('The first of a new run')
  await win.getByRole('button', { name: 'Carry on' }).click()
  await expect(win).toHaveCount(0)
  await expect(todayList.getByRole('heading', { name: 'Today · 1 of 1' })).toBeVisible()
  await expect(card).toContainText('day streak · personal best')
  await expect(card.getByRole('button', { name: 'Undo Stretch' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Day verdict' }).getByText('Day won')).toBeVisible()
  await expect(page.getByRole('link', { name: /Won-day run 1/ })).toBeVisible()
})

test('the five tabs fit without scrolling sideways', async ({ page }) => {
  await page.goto('/habits')
  const nav = page.getByRole('navigation', { name: 'Tabs' })
  await expect(nav).toBeVisible()
  // Icons only: five equal targets of at least 44 px, side by side inside the bar.
  const bar = (await nav.boundingBox())!
  const tabs = nav.getByRole('link')
  await expect(tabs).toHaveCount(5)
  let right = bar.x
  for (const tab of await tabs.all()) {
    const box = (await tab.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    expect(box.x).toBeGreaterThanOrEqual(right - 0.5)
    right = box.x + box.width
  }
  expect(right).toBeLessThanOrEqual(bar.x + bar.width + 0.5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

test('a card opens the habit page, and Back closes it', async ({ page }) => {
  await page.goto('/habits')
  await page.getByRole('link', { name: 'Add habit' }).first().click()
  await page.getByLabel('Name').fill('Stretch')
  await page.getByRole('button', { name: 'Every day' }).click()
  await page.getByRole('button', { name: 'Save habit' }).click()

  await page.getByRole('button', { name: 'Stretch: 0 day streak. Open details' }).click()
  const sheet = page.getByRole('dialog', { name: 'Stretch' })
  await expect(sheet.getByText('Every day', { exact: true })).toBeVisible()
  await expect(sheet.getByRole('heading', { name: 'Stretch' })).toBeVisible()
  await expect(
    sheet.getByRole('img', { name: /^Last 16 weeks: 0 of 0 due days done/ }),
  ).toBeVisible()
  await expect(sheet.getByText('No runs yet. The first tick starts one.')).toBeVisible()
  await expect(sheet.getByText('Tick it today to start a new run. Your best is 0.')).toBeVisible()
  await expect(sheet.getByLabel('7 days: next')).toBeVisible()
  await sheet.getByRole('button', { name: 'Mark done today' }).click()
  // The last habit wins the day: Lab's win moment, once.
  const win = page.getByRole('dialog', { name: 'Day won' })
  await win.getByRole('button', { name: 'Carry on' }).click()
  await expect(win).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Mark done today' })).toHaveCount(0)
  await expect(sheet.getByText('6 more days to reach 7.')).toBeVisible()
  await expect(page).toHaveURL(/habit=/)

  await page.goBack()
  await expect(sheet).toHaveCount(0)
  await expect(page).not.toHaveURL(/habit=/)

  // A name in today's list opens the same page; the close button shuts it.
  await page
    .getByRole('region', { name: 'Today' })
    .getByRole('button', { name: 'Stretch', exact: true })
    .click()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page).toHaveURL(/\/habits$/)
})

test('the card menu still edits, and the review strip shows only in the window', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-18T21:00:00'))
  await page.goto('/habits')
  await expect(page.getByText(/Review open till/)).toHaveCount(0)
  await page.getByRole('link', { name: 'Add habit' }).first().click()
  await page.getByLabel('Name').fill('Stretch')
  await page.getByRole('button', { name: 'Every day' }).click()
  await page.getByRole('button', { name: 'Save habit' }).click()

  await expect(page.getByText('Review open till 23:00 · 1 to decide')).toBeVisible()
  await page.getByRole('link', { name: 'Review', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Close the day' })).toBeVisible()

  await page.goto('/habits')
  await page.getByRole('button', { name: 'Stretch options' }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByLabel('Name')).toHaveValue('Stretch')
})
