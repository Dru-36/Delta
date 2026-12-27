import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'
import { CATEGORIES, openMoney as open } from './moneySeed'

/*
 * Simple logging: bank payments that are certain file themselves, the rest ask with a tap, a
 * payment is added in one line, and every payment can be marked avoidable. Alerts come from a
 * stubbed inbox; every name and amount is made up; the clock is fixed.
 */

test.use({ timezoneId: 'Asia/Kolkata', locale: 'en-GB' })

const needs = (page: Page) => page.getByRole('region', { name: 'Needs you' })
const filed = (page: Page) => page.getByRole('region', { name: 'Filed for you' })
const row = (page: Page, name: string) => page.getByRole('listitem', { name, exact: true })

test('the evening review: sure payments are filed, the rest take a tap and are remembered', async ({
  page,
}) => {
  await open(page)
  await page.goto('/review')
  const money = page.getByRole('region', { name: 'Money' })
  await expect(money).toContainText('Three to sort')
  await expect(money).toContainText('7 payments today · 4 filed')
  await money.getByRole('link').click()

  await expect(page.getByText('Evening review · Money')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Three to sort')
  await expect(filed(page).getByRole('listitem')).toHaveCount(4)
  await expect(row(page, 'TEA STALL')).toContainText('Food')
  await expect(row(page, 'PETROL PUMP')).toContainText('Transport')
  await expect(row(page, 'CITY PHARMACY')).toContainText('Health & self-care')

  // Three likely categories; the ones this place went to before come first.
  const blue = row(page, 'BLUE DOOR')
  await expect(blue.getByRole('group', { name: 'Category' }).getByRole('button')).toHaveCount(3)
  await expect(
    blue.getByRole('group', { name: 'Category' }).getByRole('button').first(),
  ).toHaveText('Food')
  await blue.getByRole('button', { name: 'All categories' }).click()
  await expect(blue.getByRole('group', { name: 'Category' }).getByRole('button')).toHaveText([
    ...CATEGORIES,
    'Loan EMI',
  ])

  // Avoidable before it has a category, then the pick: both are kept.
  await blue.getByRole('button', { name: /^Avoidable/ }).click()
  await blue.getByRole('button', { name: 'Alcohol' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two to sort')
  await expect(filed(page)).toContainText('Alcohol · remembered')
  await expect(row(page, 'BLUE DOOR').getByRole('button', { name: /^Avoidable/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // One pick settles the other payment to the same person.
  await needs(page)
    .getByRole('listitem', { name: 'RAVI K' })
    .first()
    .getByRole('button', { name: 'Transport' })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All sorted')
  await expect(filed(page).getByRole('listitem', { name: 'RAVI K' })).toHaveCount(2)
  await expect(page.getByText('7 payments today · 7 filed')).toBeVisible()

  // A ₹50 tea can be avoidable too, and a filed one can move.
  const tea = row(page, 'TEA STALL')
  await tea.getByRole('button', { name: /^Avoidable/ }).click()
  await expect(tea.getByRole('button', { name: /^Avoidable/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await tea.getByRole('button', { name: /^Food, change/ }).click()
  await tea.getByRole('button', { name: 'Groceries' }).click()
  await expect(tea.getByRole('button', { name: /^Groceries, change/ })).toBeVisible()
  await expect(tea.getByRole('button', { name: /^Avoidable/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.getByRole('button', { name: 'Looks right' }).click()
  await expect(page).toHaveURL(/\/review$/)
  await expect(money).toContainText('All sorted')

  // Nothing is filed twice after a restart.
  await page.goto('/money/inbox')
  await expect(filed(page).getByRole('listitem')).toHaveCount(7)
})

test('a deleted payment is not filed again; leaving some for later keeps them', async ({
  page,
}) => {
  await open(page)
  await page.goto('/money/inbox')
  await row(page, 'TEA STALL')
    .getByRole('button', { name: /^Food, change/ })
    .click()
  await row(page, 'TEA STALL').getByRole('link', { name: 'Edit the rest' }).click()
  await page.getByRole('button', { name: 'Delete entry' }).click()
  await expect(page.getByText('Entry deleted')).toBeVisible()
  await page.goto('/money/inbox')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Four to sort')
  await expect(needs(page)).toContainText('TEA STALL')
  await row(page, 'TEA STALL').getByRole('button', { name: 'All categories' }).click()
  await row(page, 'TEA STALL').getByRole('button', { name: /^Skip/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Three to sort')
  await page.getByRole('button', { name: 'Leave 3 for later' }).click()
  await expect(page.getByRole('link', { name: /3 payments to sort/ })).toBeVisible()
})

test('one line adds a payment: amount, what, how it was paid', async ({ page }) => {
  await open(page)
  await page.goto('/money/add')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What did you spend?')
  const line = page.getByLabel('One line: amount, what, how you paid')
  const read = page.getByRole('region', { name: 'What Delta understood' })
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await line.fill('240 lunch cash')
  await expect(read).toContainText('Lunch')
  await expect(read).toContainText('₹240')
  await expect(read).toContainText('Today · Cash')
  await expect(read.getByRole('button', { name: 'Food', exact: true })).toBeVisible()
  await line.fill('300 Ravi upi')
  await expect(read).toContainText('Today · Axis salary')
  await read.getByRole('button', { name: 'Pick a category' }).click()
  await read.getByRole('button', { name: 'Fun', exact: true }).click()
  await read.getByRole('button', { name: /^Avoidable/ }).click()
  await line.press('Enter')

  await expect(page.getByRole('region', { name: 'Recent' })).toContainText('Ravi')
  await page.goto('/money/transactions')
  const pill = page.getByRole('button', { name: 'Avoidable, Ravi' })
  await expect(pill).toHaveAttribute('aria-pressed', 'true')
  await pill.click()
  await expect(pill).toHaveAttribute('aria-pressed', 'false')

  // The full form starts from the line.
  await page.goto('/money/add')
  await line.fill('500 dinner')
  await page.getByRole('link', { name: 'Another day, money in or a transfer' }).click()
  await expect(page.getByLabel('Amount')).toHaveText('₹500')
  await expect(page.getByLabel('Note')).toHaveValue('Dinner')
  await page.getByRole('switch', { name: /^Avoidable/ }).click()
  await page.getByRole('button', { name: 'Log it' }).click()
  await expect(page.getByText('Logged ₹500')).toBeVisible()
  await page.goto('/money/transactions')
  await expect(page.getByRole('button', { name: 'Avoidable, Dinner' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('Ask answers from the names, the days and the Avoidable taps', async ({ page }) => {
  await open(page)
  await page.goto('/money/inbox')
  await row(page, 'BIRYANI HOUSE')
    .getByRole('button', { name: /^Avoidable/ })
    .click()
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Ask' })
  const ask = async (q: string) => {
    await sheet.getByLabel('Your question').fill(q)
    await sheet.getByRole('button', { name: 'Ask', exact: true }).click()
    return sheet.getByTestId('ask-answer').last()
  }
  await expect(await ask('What did biryani cost me this month?')).toContainText(
    'Biryani: ₹849 · This month',
  )
  const avoidable = await ask('How much was avoidable this month?')
  await expect(avoidable).toContainText('Avoidable spend: ₹399')
  await expect(avoidable).toContainText('1 of 9')
  await expect(await ask('What made this month expensive?')).toContainText(
    'went on just 3 payments',
  )
  await expect(await ask('Do weekends cost me more?')).toContainText('Weekends cost you')
})

for (const [look, theme] of [
  ['lab', 'light'],
  ['lab', 'dark'],
  ['body', 'light'],
  ['number', 'light'],
  ['roadwork', 'light'],
  ['chase', 'dark'],
] as const)
  test(`nothing overflows while sorting or adding (${look}, ${theme})`, async ({ page }, info) => {
    const width = info.project.use.viewport?.width ?? 0
    await open(page, look, theme)
    const fits = async () => {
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
      expect(over).toEqual({ page: 0, out: [], short: 0 })
    }
    await page.goto('/review')
    await expect(page.getByRole('region', { name: 'Money' })).toContainText('Three to sort')
    await fits()
    await shot(page, 'money-sort', `${look}-${theme}-review`, width)
    await page.getByRole('region', { name: 'Money' }).getByRole('link').click()
    await expect(filed(page)).toBeVisible()
    await row(page, 'BIRYANI HOUSE')
      .getByRole('button', { name: /^Avoidable/ })
      .click()
    await fits()
    await shot(page, 'money-sort', `${look}-${theme}-sort`, width)
    await row(page, 'BLUE DOOR').getByRole('button', { name: 'All categories' }).click()
    await fits()
    await shot(page, 'money-sort', `${look}-${theme}-open`, width)
    await page.goto('/money/add')
    await page.getByLabel(/^One line/).fill('240 lunch cash')
    await fits()
    await shot(page, 'money-sort', `${look}-${theme}-add`, width)
    await page.goto('/money/transactions')
    await expect(
      page.getByRole('button', { name: 'Avoidable, BIRYANI HOUSE', exact: true }),
    ).toBeVisible()
    await fits()
    await shot(page, 'money-sort', `${look}-${theme}-entries`, width)
  })
