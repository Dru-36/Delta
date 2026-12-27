import { expect, test, type Page } from '@playwright/test'
import { seedFightHistory, shot } from './gameSeed'

/*
 * Your body and One number, the two looks that lay Today out their own way, and the five looks in
 * Settings. Every number comes from the synthetic fight history (gameSeed.ts) seeded into this
 * browser's own database; nothing touches real data.
 */

const SHOTS = 'athlete-shots'

async function chooseLook(page: Page, look: string) {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

/** Today in a look, mid-afternoon (before the evening review window), with the fight history. */
async function openToday(page: Page, look: string) {
  await page.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0)))
  await seedFightHistory(page)
  await chooseLook(page, look)
  await page.goto('/')
}

/** How far the page, <main> and any open sheet are wider than their boxes. */
const sideways = (page: Page) =>
  page.evaluate(() => {
    const over = (el: Element | null) => (el ? el.scrollWidth - el.clientWidth : 0)
    const sheets = [...document.querySelectorAll('[role="dialog"] .overflow-y-auto')]
    return {
      page: over(document.scrollingElement),
      main: over(document.querySelector('main')),
      sheet: Math.max(0, ...sheets.map(over)),
    }
  })
const NONE = { page: 0, main: 0, sheet: 0 }

test('Settings offers five looks, and each one is set on the page', async ({ page }) => {
  await page.goto('/settings')
  const html = page.locator('html')
  const looks = page.getByRole('group', { name: 'Look' }).getByRole('button')
  await expect(looks).toHaveCount(5)
  for (const [name, id] of [
    ['Your body', 'body'],
    ['One number', 'number'],
    ['Roadwork', 'roadwork'],
    ['The Chase', 'chase'],
  ] as const) {
    const button = looks.filter({ hasText: name })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(html).toHaveAttribute('data-look', id)
  }
  await looks.filter({ hasText: 'Lab' }).first().click()
  await expect(html).not.toHaveAttribute('data-look', /.+/)
})

test('Your body Today: tapping a part swaps its details, and habits say what is left', async ({
  page,
}, info) => {
  await openToday(page, 'Your body')
  const figure = page.getByRole('region', { name: 'Your body', exact: true })
  const tag = (name: RegExp) => figure.getByRole('button', { name })
  await expect(figure.getByRole('button')).toHaveCount(5)
  for (const name of [/^Sleep/, /^Recovery/, /Food|Kcal/, /^Strain/, /Steps$/])
    await expect(tag(name)).toBeVisible()
  await expect(tag(/Steps$/)).toContainText('6,204')

  const detail = page.locator('.bd-detail')
  await expect(tag(/^Recovery/)).toHaveAttribute('aria-pressed', 'true')
  await expect(detail.getByRole('link', { name: 'All of recovery' })).toBeVisible()

  await tag(/^Sleep/).click()
  await expect(tag(/^Sleep/)).toHaveAttribute('aria-pressed', 'true')
  await expect(detail.getByRole('heading', { name: 'Sleep' })).toBeVisible()
  await expect(detail).toContainText('7 h 12 min asleep')
  await expect(detail.getByRole('link', { name: 'All of recovery' })).toHaveCount(0)

  await tag(/^Strain/).click()
  await expect(detail.getByRole('link', { name: 'All of strain' })).toBeVisible()
  await expect(detail.getByRole('region', { name: 'Training', exact: true })).toBeVisible()
  await expect(detail.getByRole('link', { name: 'All of sleep' })).toHaveCount(0)

  await tag(/Steps$/).click()
  await expect(detail.getByRole('region', { name: /^Steps: 6,204 so far/ })).toBeVisible()
  await expect(detail.getByRole('link', { name: 'All of strain' })).toHaveCount(0)

  const habits = page.getByRole('region', { name: 'Day verdict' })
  await expect(habits.getByRole('heading', { name: '2 to go' })).toBeVisible()
  expect(await sideways(page)).toEqual(NONE)
  await page.evaluate(() => document.fonts.ready)
  await shot(page, SHOTS, 'body-today', info.project.use.viewport?.width ?? 0)
})

test('One number Today: five pages, the habits sheet, nothing sideways', async ({ page }, info) => {
  await openToday(page, 'One number')
  for (const name of ['Sleep, recovery and strain', 'Day verdict', 'Food', 'Work', 'Life'])
    await expect(page.getByRole('region', { name, exact: true })).toBeAttached()
  await expect(page.locator('.nm-page')).toHaveCount(5)
  const day = page.getByRole('region', { name: 'Day verdict' })
  await expect(day).toContainText('Left to win today')
  await expect(day.getByRole('button', { name: 'Gym, done. Undo' })).toBeAttached()
  expect(await sideways(page)).toEqual(NONE)
  await page.evaluate(() => document.fonts.ready)
  await shot(page, SHOTS, 'number-today', info.project.use.viewport?.width ?? 0)

  await day.getByRole('button', { name: "Open today's habits" }).click()
  const sheet = page.getByRole('dialog', { name: "Today's habits" })
  await expect(sheet).toContainText('2 of 4 done')
  await expect(sheet).toContainText('Protein 145 g')
  expect(await sideways(page)).toEqual(NONE)
})
