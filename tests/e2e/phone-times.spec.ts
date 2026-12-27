import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'

/*
 * A habit that ticks itself from the phone's times: the form, the evening review while the night is
 * still to come, and the next morning, when the inbox's message settles yesterday. Synthetic rows in
 * this browser's own database, a fixed clock and a stubbed inbox.
 */

test.use({ timezoneId: 'Asia/Kolkata', locale: 'en-GB' })

const TODAY = '2026-12-24'
const INBOX = `https://script.google.com/macros/s/${'x'.repeat(40)}/exec?token=${'t'.repeat(20)}`

/** Yesterday and today with one phone-times habit and one done by hand; answers the inbox with `text`. */
async function open(page: Page, at: string, message: string | null, look = 'lab', earlier = false) {
  await page.clock.setFixedTime(new Date(`${TODAY}T${at}:00+05:30`))
  await page.route('https://script.google.com/**', (route) =>
    route.fulfill({
      json: {
        ok: true,
        items: message
          ? [
              ...(earlier
                ? [
                    {
                      id: 'p0',
                      receivedAt: '2026-12-23T11:19:00+05:30',
                      source: 'phone',
                      sender: 'macrodroid',
                      text: 'up=11:19;down=22:51',
                    },
                  ]
                : []),
              {
                id: 'p1',
                receivedAt: new Date(`${TODAY}T09:12:00+05:30`).toISOString(),
                source: 'phone',
                sender: 'macrodroid',
                text: message,
              },
            ]
          : [],
      },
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
      const now = new Date().toISOString()
      const base = {
        user_id: 'local',
        created_at: '2026-12-23T00:00:00.000Z',
        updated_at: now,
        deleted_at: null,
        synced_at: null,
      }
      const tx = db.transaction(['habit', 'habit_log', 'life_day', 'life_settings'], 'readwrite')
      const phone = { source: 'phone_times', upBy: '08:30', downBy: '23:00' }
      ;[
        ['anchor', 'Early and offline', phone],
        ['read', 'Read 20 min', null],
      ].forEach(([id, name, auto], i) =>
        tx.objectStore('habit').put({
          ...base,
          id,
          name,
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
          auto,
          sort_order: i,
          archived_at: null,
          sample: false,
        }),
      )
      for (const date of ['2026-12-23', '2026-12-24']) {
        tx.objectStore('habit_log').put({
          ...base,
          id: `read-${date}`,
          habit_id: 'read',
          date,
          completed: true,
          excused: null,
          missed: null,
          value: null,
          checkins: null,
          note: null,
          set_by: 'user',
          logged_at: now,
          sample: false,
        })
        tx.objectStore('life_day').put({
          ...base,
          id: `day-${date}`,
          date,
          plan_at: null,
          non_negotiables: [],
          safe_to_spend_paise: 0,
          review_at: null,
          misses: [],
          verdict: null,
          verdict_reason: null,
          paused: null,
          unscored: null,
          prior_verdict: null,
          sample: false,
        })
      }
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

const verdict = (page: Page, date: string) =>
  page.evaluate(async (date) => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('tracker')
      r.onsuccess = () => ok(r.result)
    })
    const rows = await new Promise<{ date: string; verdict: string | null }[]>((ok) => {
      const r = db.transaction('life_day').objectStore('life_day').getAll()
      r.onsuccess = () => ok(r.result)
    })
    db.close()
    return rows.find((d) => d.date === date)?.verdict ?? null
  }, date)

const noSideways = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0)

test('the form saves both times', async ({ page }) => {
  await open(page, '12:00', 'up=09:12;down=22:40')
  await page.goto('/habits/read/edit')
  await page.getByRole('button', { name: 'Phone times' }).click()
  await expect(page.getByLabel('No phone before')).toHaveValue('08:30')
  await expect(page.getByLabel('Phone down by')).toHaveValue('23:00')
  await noSideways(page)
  await page.getByLabel('Phone down by').fill('00:30')
  await page.getByRole('button', { name: 'Save habit' }).click()
  await expect(page.getByText('Habit saved')).toBeVisible()
  await page.goto('/habits/read/edit')
  await expect(page.getByLabel('Phone down by')).toHaveValue('00:30')
  await page.goto('/habits/anchor/edit')
  await expect(page.getByLabel('Phone down by')).toHaveValue('23:00')
  await shot(page, 'phone', 'form', page.viewportSize()!.width)
})

for (const look of ['lab', 'body', 'number', 'roadwork', 'chase'])
  test(`the evening waits for the night (${look})`, async ({ page }) => {
    await open(page, '21:10', 'up=09:12;down=22:40', look)
    await page.goto('/review')
    await expect(page.getByText('No phone before 08:30')).toBeVisible()
    await expect(page.getByText('09:12')).toBeVisible()
    await expect(page.getByText('Tonight', { exact: true })).toBeVisible()
    await expect(page.getByText('Waiting · settles tomorrow morning')).toBeVisible()
    await noSideways(page)
    await shot(page, 'phone', `evening-${look}`, page.viewportSize()!.width)
    await page.getByRole('button', { name: /close the day/i }).click()
    await expect(page.getByText('Waiting for morning')).toBeVisible()
    expect(await verdict(page, TODAY)).toBeNull()
    await noSideways(page)
    await shot(page, 'phone', `closed-${look}`, page.viewportSize()!.width)
  })

test('yesterday keeps waiting while its own morning is unknown', async ({ page }) => {
  await open(page, '09:15', 'up=09:12;down=22:40')
  await expect.poll(() => verdict(page, '2026-12-23')).toBeNull()
})

test('a morning off the phone and an early night win the day', async ({ page }) => {
  await open(page, '09:15', 'up=09:12;down=22:40', 'lab', true)
  await expect.poll(() => verdict(page, '2026-12-23')).toBe('won')
})

test('a late night loses it, and the review says by how much', async ({ page }) => {
  await open(page, '09:15', 'up=09:12;down=00:48', 'lab', true)
  await expect.poll(() => verdict(page, '2026-12-23')).toBe('lost')
  await page.goto('/review/2026-12-23')
  await expect(page.getByText('11:19')).toBeVisible()
  await expect(page.getByText('00:48 · 1 h 48 min late')).toBeVisible()
  await noSideways(page)
  await shot(page, 'phone', 'missed', page.viewportSize()!.width)
})

test('a phone picked up before the set time loses the day', async ({ page }) => {
  await open(page, '21:10', 'up=07:52;down=22:40')
  await page.goto('/review')
  await expect(page.getByText('07:52 · 38 min early')).toBeVisible()
  await expect(page.getByText('Your phone was used before 08:30')).toBeVisible()
  await noSideways(page)
  await shot(page, 'phone', 'early', page.viewportSize()!.width)
})
