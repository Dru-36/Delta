import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'

/*
 * The Phone card on Today and its pop-up: what the phone sent arrives from a stubbed inbox, a fixed
 * clock, and synthetic days. The card's arrow opens the pop-up, which steps back to finished days.
 */

test.use({ timezoneId: 'Asia/Kolkata', locale: 'en-GB' })

const INBOX = `https://script.google.com/macros/s/${'x'.repeat(40)}/exec?token=${'t'.repeat(20)}`
const LOOKS = ['lab', 'body', 'number', 'roadwork', 'chase']

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
// First and last use of 15 past days, 9 to 23 December; four early mornings, each before a late night.
const PAST = [
  [520, 1370], [515, 1432], [472, 1475], [528, 1371], [520, 1366], [499, 1410], [532, 1378],
  [525, 1449], [468, 1502], [511, 1374], [522, 1362], [534, 1379], [487, 1428], [519, 1370],
  [528, 1361],
] as const // prettier-ignore

/** One message a day, sent the next morning, then today's at 20:00. */
function messages(days: number) {
  const items = PAST.slice(PAST.length - days).map(([first, down], i) => {
    const day = 23 - days + 1 + i
    const list = [`${day} ${clock(first)}-${clock(first + 4)}`]
    for (let m = first + 40, k = 0; m < down - 40; m += 38 + ((k * 17) % 29), k += 1)
      if (m < 1000 || m > 1130) list.push(`${day} ${clock(m)}-${clock(m + 3 + ((k * 5) % 11))}`)
    list.push(`${down - 9 >= 1440 ? day + 1 : day} ${clock(down - 9)}-${clock(down)}`)
    return {
      id: `d${day}`,
      receivedAt: `2026-12-${pad(day + 1)}T08:10:00+05:30`,
      source: 'phone',
      sender: 'macrodroid',
      text: `log=${list.join(',')}`,
    }
  })
  items.push({
    id: 'today',
    receivedAt: '2026-12-24T20:00:00+05:30',
    source: 'phone',
    sender: 'macrodroid',
    text: 'log=24 08:05-08:08,24 09:14-09:20,24 11:08-11:13,24 13:06-13:25,24 15:20-15:26,24 18:12-18:21,24 18:50-19:04,24 19:48-19:58,24 20:00-',
  })
  return items
}

async function open(page: Page, look = 'lab', days = 15, at = '20:30') {
  await page.clock.setFixedTime(new Date(`2026-12-24T${at}:00+05:30`))
  await page.route('https://script.google.com/**', (route) =>
    route.fulfill({
      json: { ok: true, items: days ? messages(days) : [] },
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
  await page.addInitScript((l) => l !== 'lab' && localStorage.setItem('delta:look', l), look)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(
    async ({ inbox, look }) => {
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        const r = indexedDB.open('tracker')
        r.onsuccess = () => ok(r.result)
        r.onerror = () => fail(r.error)
      })
      const base = {
        user_id: 'local',
        created_at: '2026-12-24T00:00:00.000Z',
        updated_at: new Date().toISOString(),
        deleted_at: null,
        synced_at: null,
      }
      const tx = db.transaction(['habit', 'life_settings'], 'readwrite')
      tx.objectStore('habit').put({
        ...base,
        id: 'anchor',
        name: 'Early and offline',
        description: null,
        icon: null,
        color: null,
        type: 'boolean',
        target_value: null,
        unit: null,
        frequency: { type: 'daily' },
        goal_id: null,
        identity: null,
        checkins: null,
        required_checkins: null,
        miss_reasons: null,
        private: false,
        auto: { source: 'phone_times', upBy: '08:30', downBy: '23:00' },
        sort_order: 0,
        archived_at: null,
        sample: false,
      })
      tx.objectStore('life_settings').put({
        ...base,
        id: 'settings',
        data: { captureUrl: inbox, look, verdictRule: 2 },
      })
      await new Promise<void>((ok, fail) => {
        tx.oncomplete = () => ok()
        tx.onerror = () => fail(tx.error)
      })
      db.close()
    },
    { inbox: INBOX, look },
  )
  await page.reload()
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
}

const card = (page: Page) => page.getByRole('region', { name: 'Phone', exact: true })

/** Nothing on the page, or in the pop-up, is wider than the screen. */
const noSideways = async (page: Page) => {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0)
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('[role=dialog] *')]
      .filter((e) => {
        const r = e.getBoundingClientRect()
        return r.right > innerWidth + 1 || r.left < -1
      })
      .map((e) => e.textContent?.slice(0, 30)),
  )
  expect(wide).toEqual([])
}

for (const look of LOOKS)
  test(`the card and its pop-up (${look})`, async ({ page }) => {
    const width = page.viewportSize()!.width
    await open(page, look)
    await expect(card(page)).toContainText('08:05')
    await expect(card(page)).toContainText('9')
    await expect(card(page)).toContainText('1 h 12')
    await expect(card(page)).toContainText('As of 20:00')
    await expect(card(page)).not.toContainText('Phone down')
    await noSideways(page)

    // Only the arrow opens it.
    await card(page).getByText('First use').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await card(page).getByRole('button', { name: 'Open phone details' }).click()
    const sheet = page.getByRole('dialog', { name: 'Phone' })
    await expect(sheet.getByText('Not yet')).toBeVisible()
    await expect(sheet.getByText('2 h 30 min left')).toBeVisible()
    await expect(sheet.getByText('fewer than usual by now')).toBeVisible()
    await expect(sheet.getByText('8 of 14')).toBeAttached()
    await expect(sheet.getByText('No phone before 08:30 on 10. Both on 8.')).toBeAttached()
    await expect(sheet.getByText('All 4 days you started')).toBeAttached()
    await noSideways(page)
    if (process.env.SHOTS_DIR) {
      await page.waitForTimeout(700)
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/phone/open-${look}-${width}.png` })
    }

    await sheet.getByRole('button', { name: 'Previous day' }).click()
    await expect(sheet.getByText('Wed 23 Dec')).toBeVisible()
    await expect(sheet.getByText('22:41')).toBeVisible()
    await expect(sheet.getByText('19 min early')).toBeVisible()
    await noSideways(page)
    if (process.env.SHOTS_DIR) {
      await page.setViewportSize({ width, height: 1750 })
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/phone/full-${look}-${width}.png` })
      await page.setViewportSize({ width, height: 800 })
    }
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toHaveCount(0)
    await shot(page, 'phone', `today-${look}`, width)
  })

test('the pop-up is dark in the light app', async ({ page }) => {
  const width = page.viewportSize()!.width
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page)
  const theme = page.locator('html')
  await expect(theme).toHaveAttribute('data-theme', 'light')
  await expect(card(page)).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await card(page).getByRole('button', { name: 'Open phone details' }).click()
  await expect(page.locator('.sheet-panel')).toHaveCSS('background-color', 'rgb(24, 29, 26)')
  await expect(page.getByRole('heading', { name: 'Phone' }).last()).toHaveCSS(
    'color',
    'rgb(238, 242, 238)',
  )
  await expect(theme).toHaveAttribute('data-theme', 'light')
  if (process.env.SHOTS_DIR) {
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/phone/open-light-${width}.png` })
    await page.getByRole('button', { name: 'Close' }).click()
    await shot(page, 'phone', 'today-light', width)
  }
})

test('no card before the phone has sent anything', async ({ page }) => {
  await open(page, 'lab', 0)
  await page.waitForTimeout(500)
  await expect(card(page)).toHaveCount(0)
})

test('the first days say what is still to come', async ({ page }) => {
  const width = page.viewportSize()!.width
  await open(page, 'lab', 1)
  await card(page).getByRole('button', { name: 'Open phone details' }).click()
  const sheet = page.getByRole('dialog', { name: 'Phone' })
  await expect(sheet.getByText('Your usual shows after 3 full days')).toBeVisible()
  await expect(sheet.getByText('unlocks a day')).toHaveCount(0)
  await noSideways(page)
  if (process.env.SHOTS_DIR) {
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/phone/first-${width}.png` })
  }
})
