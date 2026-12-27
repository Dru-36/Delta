import { expect, test, type Page } from '@playwright/test'
import { IDS, seedSentence, TODAY } from './sentenceSeed'

/*
 * Nothing scrolls sideways: every main route, in every look, at a phone's width. The page (and the
 * <main> it scrolls in, and any open sheet) must be no wider than the screen. Rails that scroll
 * sideways on purpose (chip rows, the habit cards) scroll inside themselves, so they don't count.
 * Every row is synthetic and seeded into this browser's own database.
 */

const LOOKS = [
  ['lab', 'Lab'],
  ['body', 'Your body'],
  ['number', 'One number'],
  ['roadwork', 'Roadwork'],
  ['chase', 'The Chase'],
] as const

const ROUTES = [
  '/',
  '/habits',
  `/habits?habit=${IDS.read}`,
  '/habits?tab=goals',
  '/habits?tab=plan',
  '/review',
  '/workout',
  '/workout/history',
  '/workout/exercises',
  '/money',
  '/money/accounts',
  '/money/transactions',
  '/money/budgets',
  '/record?range=week',
  '/record?range=month',
  '/record?range=year',
  '/record?range=all',
  '/settings',
  '/progress',
  '/body/weight',
  '/health/recovery',
  '/health/sleep',
  '/health/strain',
  '/health/monitor',
  '/health/energy',
  '/health/age',
]

/** How far each scroller is wider than its box (0 when nothing scrolls sideways). */
const sideways = () => {
  const over = (el: Element | null) => (el ? el.scrollWidth - el.clientWidth : 0)
  const sheets = [...document.querySelectorAll('[role="dialog"] .overflow-y-auto')]
  return {
    page: over(document.scrollingElement),
    main: over(document.querySelector('main')),
    sheet: Math.max(0, ...sheets.map(over)),
  }
}

/** What pokes out past the right edge of <main>, to name the offender when the check fails. */
const offenders = () => {
  const main = document.querySelector('main')
  if (!main) return []
  const edge = main.getBoundingClientRect().right + 0.5
  return [...main.querySelectorAll('*')]
    .filter((el) => el.getBoundingClientRect().right > edge)
    .slice(0, 3)
    .map(
      (el) =>
        `<${el.tagName.toLowerCase()} class="${el.className}"> ${el.textContent?.slice(0, 40)}`,
    )
}

async function check(page: Page, route: string, look: string) {
  // Let the live queries fill the screen and the welcome go.
  await page.waitForTimeout(400)
  const found = await page.evaluate(sideways)
  const why = found.main > 0 ? await page.evaluate(offenders) : []
  expect(found, `${look} ${route} ${why.join(' | ')}`).toEqual({ page: 0, main: 0, sheet: 0 })
}

for (const [id, name] of LOOKS) {
  test(`no page scrolls sideways at 360 px in ${id}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'narrow', 'The narrow project is the 360 px phone')
    test.setTimeout(120_000)
    await page.clock.setFixedTime(new Date(`${TODAY}T21:00:00`))
    await seedSentence(page, 310)
    await page.goto('/settings')
    await page
      .getByRole('group', { name: 'Look' })
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .click()
    for (const route of ROUTES) {
      await page.goto(route)
      await expect(page.locator('main')).not.toBeEmpty()
      await check(page, route, id)
    }
    // A live session, full screen.
    await page.goto('/workout')
    await page.getByRole('button', { name: 'Start empty' }).click()
    await expect(page).toHaveURL(/\/workout\/session$/)
    await check(page, '/workout/session', id)
  })
}
