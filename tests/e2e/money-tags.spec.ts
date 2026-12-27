import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'
import { openMoney } from './moneySeed'

/*
 * Tags: a trip gathers its payments by its dates, earlier ones are ticked, and Ask adds it all up.
 * Every name and amount is made up; the clock is fixed at 26 Dec 2026.
 */

test.use({ timezoneId: 'Asia/Kolkata', locale: 'en-GB' })

const box = (page: Page, name: RegExp) => page.getByRole('checkbox', { name })
const pill = (page: Page, tag: string, entry: string) =>
  page.getByRole('button', { name: `${tag}, ${entry}`, exact: true })

/** Portugal, 8–13 Dec, with the 5 Dec payment ticked: ₹10,040 in the dates and ₹1,200 before. */
async function makeTrip(page: Page) {
  await page.goto('/money/transactions')
  await page.getByRole('link', { name: 'New tag' }).click()
  await page.getByLabel('Tag', { exact: true }).fill('Portugal')
  await page.getByLabel('First day').fill('2026-12-08')
  await page.getByLabel('Last day').fill('2026-12-13')
  await expect(page.getByRole('status').filter({ hasText: 'these days' })).toContainText(
    '4 payments on these days get the tag',
  )
}

test('a trip: made once, earlier payments ticked, filtered, summed and asked about', async ({
  page,
}) => {
  await openMoney(page)
  await makeTrip(page)
  await page.getByRole('button', { name: 'Make tag' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paid for any of it earlier?')
  await box(page, /Blue Door/).click()
  await expect(box(page, /Blue Door/)).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('link', { name: 'Done · 1 added' }).click()

  await expect(page.getByText('Portugal · 5 payments')).toBeVisible()
  await expect(page.getByText('₹11,240')).toBeVisible()
  // Off by a tap, and back from the toast.
  await pill(page, 'Portugal', 'Phone repair').click()
  await expect(page.getByText('Portugal · 4 payments')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Portugal · 5 payments')).toBeVisible()

  await page.getByRole('link', { name: 'By category' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Portugal')
  await expect(page.getByRole('region', { name: 'Cost in all' })).toContainText('₹11,240')
  await expect(page.getByRole('region', { name: 'By category' })).toContainText('Shopping')
  await expect(page.getByText('While away').locator('..')).toContainText('₹10,040')

  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Ask' })
  await sheet.getByLabel('Your question').fill('How much did I spend on Portugal?')
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(sheet.getByTestId('ask-answer')).toContainText('Portugal: ₹11,240')
})

test('renaming keeps the payments; deleting keeps them too and can be undone', async ({ page }) => {
  await openMoney(page)
  await makeTrip(page)
  await page.getByRole('button', { name: 'Make tag' }).click()
  await box(page, /Blue Door/).click()
  await page.getByRole('link', { name: 'Done · 1 added' }).click()
  await page.getByRole('link', { name: 'By category' }).click()
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByLabel('Tag', { exact: true }).fill('Food')
  await page.getByRole('button', { name: 'Save tag' }).click()
  await expect(page.getByRole('alert')).toHaveText('Food is already a category. Pick another name.')
  await page.getByLabel('Tag', { exact: true }).fill('Lisbon 2026')
  await page.getByRole('button', { name: 'Save tag' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lisbon 2026')
  await expect(page.getByRole('region', { name: 'Cost in all' })).toContainText('₹11,240')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Lisbon 2026' })).toBeVisible()

  await page.getByRole('link', { name: 'Lisbon 2026' }).click()
  await page.getByRole('link', { name: 'By category' }).click()
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Delete tag' }).click()
  await expect(page.getByText('Tag deleted. The payments stay.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Lisbon 2026' })).toHaveCount(0)
  await expect(page.getByText('Phone repair')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('link', { name: 'Lisbon 2026' }).click()
  await expect(page.getByText('Lisbon 2026 · 5 payments')).toBeVisible()
})

test('a # in the one line tags it, making the tag when it is new', async ({ page }) => {
  await openMoney(page)
  await page.goto('/money/add')
  const line = page.getByLabel('One line: amount, what, how you paid')
  const read = page.getByRole('region', { name: 'What Delta understood' })
  await line.fill('700 paint cash #new-flat')
  await expect(read).toContainText('Paint')
  await expect(read.getByRole('button', { name: 'New tag: New flat, this payment' })).toBeVisible()
  await line.press('Enter')
  await expect(page.getByText('Logged ₹700')).toBeVisible()

  // The full form carries the tag over, and an entry's own page can change it.
  await page.goto('/money/add')
  await line.fill('300 lamp cash #newflat')
  await page.getByRole('link', { name: 'Another day, money in or a transfer' }).click()
  await expect(pill(page, 'New flat', 'this entry')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Log it' }).click()
  await expect(page.getByText('Logged ₹300')).toBeVisible()
  await page.goto('/money/transactions?tag=new%20flat')
  await expect(page.getByText('New flat · 2 payments')).toBeVisible()
  await expect(page.getByText('₹1,000')).toBeVisible()
  await page.getByRole('link', { name: /Lamp/ }).click()
  await pill(page, 'New flat', 'this entry').click()
  await page.getByRole('button', { name: 'Save entry' }).click()
  await expect(page.getByText('Entry saved')).toBeVisible()
  await page.goto('/money/transactions?tag=new%20flat')
  await expect(page.getByText('New flat · 1 payment', { exact: true })).toBeVisible()
})

test('a trip that is on tags today’s payment by itself, unless it is tapped off', async ({
  page,
}) => {
  await openMoney(page)
  // Today's sure bank payments file themselves first.
  await page.goto('/money/inbox')
  await expect(page.getByRole('region', { name: 'Filed for you' })).toContainText('TEA STALL')
  await page.goto('/money/tags/new')
  await page.getByLabel('Tag', { exact: true }).fill('Goa')
  await page.getByLabel('First day').fill('2026-12-26')
  await page.getByLabel('Last day').fill('2026-12-30')
  await page.getByRole('button', { name: 'Make tag' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paid for any of it earlier?')
  await page.goto('/money/add')
  await page.getByLabel(/^One line/).fill('240 lunch cash')
  const goa = pill(page, 'Goa', 'this payment')
  await expect(goa).toHaveAttribute('aria-pressed', 'true')
  await goa.click()
  await expect(goa).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Logged ₹240')).toBeVisible()
  await page.goto('/money/transactions')
  await expect(pill(page, 'Goa', 'Lunch')).toHaveAttribute('aria-pressed', 'false')
  await expect(pill(page, 'Goa', 'TEA STALL')).toHaveAttribute('aria-pressed', 'true')
})

for (const [look, theme] of [
  ['lab', 'light'],
  ['lab', 'dark'],
  ['body', 'light'],
  ['number', 'light'],
  ['roadwork', 'light'],
  ['chase', 'dark'],
] as const)
  test(`tag screens fit (${look}, ${theme})`, async ({ page }, info) => {
    const width = info.project.use.viewport?.width ?? 0
    await openMoney(page, look, theme)
    const step = async (name: string) => {
      const over = await page.evaluate(() => {
        const main = document.querySelector('main')!
        const edge = main.getBoundingClientRect().right + 0.5
        return {
          page: document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
          out: [...main.querySelectorAll('*')]
            .filter((el) => el.getBoundingClientRect().right > edge)
            .map((el) => el.textContent?.slice(0, 40)),
          short: [...main.querySelectorAll('.rv-chip:not(.so-avoid-sm)')].filter(
            (el) => el.getBoundingClientRect().height < 44,
          ).length,
        }
      })
      expect(over, name).toEqual({ page: 0, out: [], short: 0 })
      await shot(page, 'money-tags', `${look}-${theme}-${name}`, width)
    }
    await makeTrip(page)
    await step('new')
    await page.getByRole('button', { name: 'Make tag' }).click()
    await box(page, /Blue Door/).click()
    await expect(page.getByRole('link', { name: 'Done · 1 added' })).toBeVisible()
    await step('earlier')
    await page.getByRole('link', { name: 'Done · 1 added' }).click()
    await expect(page.getByText('Portugal · 5 payments')).toBeVisible()
    await step('list')
    await page.getByRole('link', { name: 'By category' }).click()
    await expect(page.getByRole('region', { name: 'By category' })).toBeVisible()
    await step('trip')
    // The longest name there can be.
    await page.goto('/money/tags/new')
    await page.getByLabel('Tag', { exact: true }).fill('Wedding shopping Leeds')
    await page.getByRole('button', { name: 'Make tag' }).click()
    await box(page, /Phone repair/).click()
    await expect(page.getByRole('link', { name: 'Done · 1 added' })).toBeVisible()
    await page.goto('/money/transactions')
    await expect(pill(page, 'Portugal', 'Phone repair')).toBeVisible()
    await step('all')
    await page.goto('/money/add')
    await page.getByLabel(/^One line/).fill('240 lunch cash #portugal')
    await step('add')
    await page.goto('/money/tag/wedding%20shopping%20leeds/edit')
    await expect(page.getByRole('button', { name: 'Delete tag' })).toBeVisible()
    await step('edit')
  })
