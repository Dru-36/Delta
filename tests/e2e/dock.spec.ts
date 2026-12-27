import { expect, test, type Locator, type Page } from '@playwright/test'
import { addHabit, seedFightHistory } from './gameSeed'

/* The bottom bar (icons only, a name on press and hold), Ask beside it, and what a habit shows. */

const LOOKS = ['Lab', 'Your body', 'One number', 'Roadwork', 'The Chase'] as const

async function chooseLook(page: Page, look: (typeof LOOKS)[number]) {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

const opacity = (el: Locator) => el.evaluate((n) => Number(getComputedStyle(n).opacity))

/** Presses the middle of an element with a finger, for as long as `ms`. */
async function press(page: Page, el: Locator, ms: number) {
  const box = (await el.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
}

test('press and hold names a tab and does not open it; a tap does', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Tabs' })
  const money = nav.getByRole('link', { name: 'Money', exact: true })
  const tip = money.locator('.dock-tip')
  expect(await opacity(tip)).toBe(0)
  await press(page, money, 500)
  await expect.poll(() => opacity(tip)).toBe(1)
  await expect(tip).toHaveText('Money')
  await page.mouse.up()
  await page.waitForTimeout(150)
  await expect(page).toHaveURL(/\/$/)

  await money.click()
  await expect(page).toHaveURL(/\/money$/)
  await expect(money).toHaveAttribute('aria-current', 'page')
})

test('keyboard focus names a tab and Ask', async ({ page }) => {
  await page.goto('/')
  const train = page
    .getByRole('navigation', { name: 'Tabs' })
    .getByRole('link', { name: 'Train', exact: true })
  await expect(train).toBeVisible()
  // Reached with Tab, so the browser counts it as keyboard focus.
  await page.getByRole('link', { name: 'Habits', exact: true }).last().focus()
  await page.keyboard.press('Tab')
  await expect(train).toBeFocused()
  await expect.poll(() => opacity(train.locator('.dock-tip'))).toBe(1)
})

for (const look of LOOKS)
  test(`Ask sits beside the bar and covers nothing in ${look}`, async ({ page }) => {
    if (look !== 'Lab') await chooseLook(page, look)
    for (const path of ['/', '/habits', '/workout', '/money', '/progress', '/settings']) {
      await page.goto(path)
      const nav = (await page.getByRole('navigation', { name: 'Tabs' }).boundingBox())!
      const ask = (await page.getByRole('button', { name: 'Ask', exact: true }).boundingBox())!
      expect(ask.x).toBeGreaterThanOrEqual(nav.x + nav.width)
      expect(Math.abs(ask.y + ask.height / 2 - (nav.y + nav.height / 2))).toBeLessThanOrEqual(2)
      expect(ask.x + ask.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    }
  })

for (const width of [360, 384])
  for (const look of LOOKS)
    test(`the day arrows clear the date in ${look} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      // Saturday to Wednesday in September: the longest weekday and month among them.
      await page.clock.setFixedTime(new Date('2026-09-30T15:00:00'))
      await seedFightHistory(page)
      if (look !== 'Lab') await chooseLook(page, look)
      await page.goto('/')
      const back = page.getByRole('button', { name: 'Previous day' })
      const next = page.getByRole('button', { name: 'Next day' })
      for (let i = 0; i < 5; i++) {
        const gaps = await page.evaluate(() => {
          const by = (n: string) => document.querySelector(`button[aria-label="${n}"]`)!
          const [b, n] = [by('Previous day'), by('Next day')]
          const text = b.nextElementSibling!
          // The ink itself, not its box, so text spilling out of the box is caught.
          const range = document.createRange()
          range.selectNodeContents(text)
          const ink = range.getBoundingClientRect()
          const after = n.nextElementSibling ?? n.parentElement!.nextElementSibling
          return {
            left: ink.left - b.getBoundingClientRect().right,
            right: n.getBoundingClientRect().left - ink.right,
            after: after ? after.getBoundingClientRect().left - n.getBoundingClientRect().right : 9,
          }
        })
        expect(gaps.left).toBeGreaterThanOrEqual(0)
        expect(gaps.right).toBeGreaterThanOrEqual(0)
        expect(gaps.after).toBeGreaterThanOrEqual(0)
        await expect(next).toBeVisible()
        await back.click()
      }
    })

test('a habit keeps the icon chosen for it, and Automatic takes it back to its name', async ({
  page,
}) => {
  await addHabit(page, 'Read')
  await page.getByRole('button', { name: 'Read options' }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Icon: Automatic. Change' }).click()
  const sheet = page.getByRole('dialog', { name: 'Icon' })
  await expect(sheet.getByRole('button', { name: 'Automatic' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await sheet.getByRole('button', { name: 'Coffee', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await page.getByRole('button', { name: 'Save habit' }).click()

  await page.getByRole('button', { name: 'Read options' }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Icon: Coffee. Change' }).click()
  await sheet.getByRole('button', { name: 'Automatic' }).click()
  await expect(page.getByRole('button', { name: 'Icon: Automatic. Change' })).toBeVisible()
})

test('the habit page shows its medals: the best streak earns, this one counts down', async ({
  page,
}) => {
  await seedFightHistory(page)
  await page.goto('/habits')
  await page.getByRole('button', { name: /^Gym: \d+ day streak\. Open details$/ }).click()
  const medals = page.getByRole('dialog', { name: 'Gym' }).getByRole('list', { name: 'Medals' })
  await expect(medals.getByRole('listitem')).toHaveCount(5)
  await expect(medals).toContainText('First week, 7 days: earned')
  await expect(medals).toContainText(/The hundred, 100 days: \d+ to go/)
})

test("Lab's win moment shows once, with the run", async ({ page }) => {
  await addHabit(page, 'Stretch')
  await page.getByRole('button', { name: 'Stretch, mark done' }).click()
  const win = page.getByRole('dialog', { name: 'Day won' })
  await expect(win).toContainText('The first of a new run')
  await page.keyboard.press('Escape')
  await expect(win).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Stretch, done. Undo' })).toBeVisible()
  await expect(win).toHaveCount(0)
})
