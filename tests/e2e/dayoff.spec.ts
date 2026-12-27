import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'

/*
 * Rest or time off: setting it, what it pauses on each screen, coming back, and the evening review,
 * in every look. Six synthetic habits with a 12-day streak; the clock is fixed at Sat 26 Dec 2026.
 */

const SHOTS = 'dayoff-shots'
const LOOKS = [
  { look: 'Lab', file: 'lab' },
  { look: 'Your body', file: 'body' },
  { look: 'One number', file: 'number' },
  { look: 'Roadwork', file: 'roadwork' },
  { look: 'The Chase', file: 'chase' },
] as const

const MOVE = 'Move every day'
const EAT = 'Eat enough protein'
const LEARN = 'Learn a skill'
const CALM = 'Meditate'
const SLEEP = 'Sleep 7 hours'
const PHONE = 'Evenings off screens'

async function seed(page: Page, opts: { at?: string; trained?: boolean } = {}) {
  await page.clock.setFixedTime(new Date(opts.at ?? '2026-12-26T10:00:00'))
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(
    async ({ names, trained }) => {
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        const r = indexedDB.open('tracker')
        r.onsuccess = () => ok(r.result)
        r.onerror = () => fail(r.error)
      })
      const iso = (back: number) => {
        const d = new Date()
        d.setHours(12, 0, 0, 0)
        d.setDate(d.getDate() - back)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      }
      const now = new Date().toISOString()
      const base = (created = now) => ({
        user_id: 'local',
        created_at: created,
        updated_at: now,
        deleted_at: null,
        synced_at: null,
      })
      const autos = [
        { source: 'workout', and: [{ source: 'steps', goal: 7500 }] },
        { source: 'protein', goal: 145 },
        null,
        null,
        { source: 'sleep', hours: 7 },
        { source: 'phone_times', upBy: '08:30', downBy: '23:00' },
      ]
      const tx = db.transaction(
        ['habit', 'habit_log', 'life_day', 'health_day', 'workout_session'],
        'readwrite',
      )
      const created = new Date(Date.now() - 12.2 * 86_400_000).toISOString()
      names.forEach((name, i) => {
        const id = crypto.randomUUID()
        tx.objectStore('habit').put({
          ...base(created),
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
          private: null,
          auto: autos[i],
          sort_order: i,
          archived_at: null,
        })
        for (let back = 12; back >= 1; back--)
          tx.objectStore('habit_log').put({
            ...base(),
            id: crypto.randomUUID(),
            habit_id: id,
            date: iso(back),
            completed: true,
            value: null,
            excused: null,
            missed: null,
            checkins: null,
            note: null,
            set_by: autos[i] ? 'auto' : 'user',
            logged_at: now,
          })
      })
      for (let back = 12; back >= 0; back--) {
        const date = iso(back)
        if (back > 0)
          tx.objectStore('life_day').put({
            ...base(),
            id: crypto.randomUUID(),
            date,
            plan_at: null,
            non_negotiables: [],
            safe_to_spend_paise: 0,
            review_at: null,
            misses: [],
            verdict: 'won',
            verdict_reason: null,
            paused: null,
            unscored: null,
            prior_verdict: null,
          })
        tx.objectStore('health_day').put({
          ...base(),
          id: crypto.randomUUID(),
          date,
          source: 'google_health',
          fetched_at: now,
          sleep_start: `${iso(back + 1)}T23:00:00`,
          sleep_end: `${date}T07:00:00`,
          sleep_minutes_asleep: 440,
          sleep_minutes_awake: 30,
          sleep_minutes_in_period: 480,
          resting_hr: 58,
          hrv_ms: 46,
          steps: back === 0 ? 3120 : 9100,
          active_zone_minutes: 20,
          protein_g: null,
        })
        // Trained each day but today, unless asked.
        if (back > 0 || trained)
          tx.objectStore('workout_session').put({
            ...base(),
            id: crypto.randomUUID(),
            routine_id: null,
            gym_id: null,
            name: 'Workout',
            started_at: new Date(`${date}T07:10:00`).toISOString(),
            finished_at: new Date(`${date}T07:58:00`).toISOString(),
            notes: null,
          })
      }
      await new Promise((ok, fail) => {
        tx.oncomplete = ok
        tx.onerror = () => fail(tx.error)
      })
    },
    { names: [MOVE, EAT, LEARN, CALM, SLEEP, PHONE], trained: opts.trained ?? false },
  )
}

async function chooseLook(page: Page, look: string) {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

const noSideways = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
const open = (page: Page) =>
  page.getByRole('button', { name: 'Rest or time off', exact: true }).first().click()
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Rest or time off' })
const counts = async (page: Page, names: string[]) => {
  for (const name of [MOVE, EAT, LEARN, CALM, SLEEP, PHONE])
    await expect(sheet(page).getByRole('switch', { name })).toBeChecked({
      checked: names.includes(name),
    })
}

for (const l of LOOKS) {
  test(`${l.look}: a vacation from the sheet to every screen`, async ({ page }, info) => {
    const width = info.project.use.viewport?.width ?? 0
    await seed(page)
    if (l.look !== 'Lab') await chooseLook(page, l.look)
    await page.goto('/habits')
    await open(page)
    const s = sheet(page)
    await s.getByRole('button', { name: 'Vacation' }).click()
    await expect(s.getByRole('button', { name: 'Pick the first day' })).toBeDisabled()
    await s.getByRole('button', { name: 'Sat 26 Dec' }).click()
    await expect(s).toContainText('From Sat 26 Dec. Now tap the last day.')
    await s.getByRole('button', { name: 'Sun 3 Jan' }).click()
    await expect(s).toContainText('Sat 26 Dec to Sun 3 Jan · 9 days')
    await counts(page, [CALM, SLEEP])
    await noSideways(page)
    if (process.env.SHOTS_DIR) {
      await page.waitForTimeout(500)
      await page.screenshot({
        path: `${process.env.SHOTS_DIR}/${SHOTS}/${l.file}-sheet-${width}.png`,
      })
    }
    await s.getByRole('button', { name: 'Pause 4 habits' }).click()
    await expect(s).toHaveCount(0)

    // Habits: the card is on hold with its streak, and the list puts paused ones last.
    const card = page.getByRole('region', { name: 'Habit cards' }).getByRole('article').first()
    await expect(card).toContainText('On hold until 3 Jan')
    await expect(card).toContainText('Vacation. Picks up at 12 on Mon 4 Jan')
    const rows = page.getByRole('region', { name: 'Today' }).getByRole('listitem')
    await expect(rows.nth(0)).toContainText(CALM)
    await expect(rows.nth(5)).toContainText('On hold')
    await expect(page.getByRole('heading', { name: /^Today · \d of 2$/ })).toBeVisible()
    const off = page.getByRole('region', { name: 'Time off' })
    await expect(off).toContainText('Vacation · day 1 of 9')
    await expect(off).toContainText('4 habits paused until 3 Jan')
    await noSideways(page)
    await shot(page, SHOTS, `${l.file}-habits`, width)

    // Today: the banner, the count and the training card.
    await page.goto('/')
    await expect(off).toContainText('Vacation · day 1 of 9')
    if (l.look === 'Your body')
      await page
        .getByRole('button', { name: /strain/i })
        .first()
        .click()
    await expect(page.getByText(`${MOVE} is paused`)).toBeVisible()
    await expect(page.getByText('3,120 steps so far.')).toBeVisible()
    await expect(page.getByText('Workout streak 12, on hold.')).toBeVisible()
    await noSideways(page)
    await shot(page, SHOTS, `${l.file}-today`, width)

    // Back early: today counts again, and Undo brings the vacation back.
    await page.goto('/')
    await off.getByRole('button', { name: "I'm back" }).click()
    await expect(off).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(off).toContainText('Vacation · day 1 of 9')
  })
}

test('a rest day is two taps, holds both streaks, and the day can still be won', async ({
  page,
}) => {
  await seed(page)
  await page.goto('/')
  await open(page)
  await counts(page, [LEARN, CALM, SLEEP, PHONE])
  await expect(sheet(page)).toContainText('0 of 2 rest days used this week')
  await expect(sheet(page).getByRole('button', { name: "Until I'm back" })).toHaveCount(0)
  await sheet(page).getByRole('button', { name: 'Pause 2 habits' }).click()
  const off = page.getByRole('region', { name: 'Time off' })
  await expect(off).toContainText('Rest day')
  await expect(off).toContainText(`${MOVE} and ${EAT} paused today`)
  await expect(page.getByRole('region', { name: 'Day verdict' })).toContainText('of 4 done')
  await expect(page.getByRole('region', { name: 'Day verdict' })).toContainText('2 paused')
  await expect(page.getByRole('button', { name: /^S, 26 Dec.*day off/ })).toBeVisible()
  await off.getByRole('button', { name: 'Undo' }).click()
  await expect(off).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rest or time off', exact: true })).toBeVisible()
})

test('each reason starts with its own habits and length', async ({ page }) => {
  await seed(page)
  await page.goto('/')
  await open(page)
  const s = sheet(page)
  const pressed = (name: string) =>
    expect(s.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
  await s.getByRole('button', { name: 'Sick' }).click()
  await pressed('Today')
  await counts(page, [CALM, SLEEP, PHONE])
  await s.getByRole('button', { name: 'Injury' }).click()
  await pressed("Until I'm back")
  await counts(page, [EAT, LEARN, CALM, SLEEP, PHONE])
  await s.getByRole('button', { name: 'Festival or event' }).click()
  await pressed('Today')
  await counts(page, [LEARN, CALM, SLEEP])
  // A flip is for this day off only.
  await s.getByRole('switch', { name: EAT }).click()
  await expect(s.getByRole('button', { name: 'Pause 2 habits' })).toBeEnabled()
  for (const name of [MOVE, PHONE]) await s.getByRole('switch', { name }).click()
  await expect(s.getByRole('button', { name: 'Hold workout streak only' })).toBeEnabled()
  for (const name of [MOVE, EAT, LEARN, CALM, SLEEP, PHONE])
    await s.getByRole('switch', { name }).click()
  await s.getByRole('button', { name: 'Pause everything' }).click()
  await expect(page.getByRole('region', { name: 'Day verdict' })).toContainText(
    'Paused · Festival or event',
  )
})

test('a third rest day in a week is refused in words', async ({ page }) => {
  await seed(page)
  await page.goto('/')
  await open(page)
  const s = sheet(page)
  await s.getByRole('button', { name: 'Pick dates' }).click()
  await s.getByRole('button', { name: 'Mon 28 Dec' }).click()
  await s.getByRole('button', { name: 'Wed 30 Dec' }).click()
  await expect(s.getByRole('alert')).toContainText('Rest is 2 days a week at most')
  await expect(s.getByRole('button', { name: 'Pause 2 habits' })).toBeDisabled()
})

test('a vacation ahead shows when it starts, and can be changed or removed', async ({ page }) => {
  await seed(page)
  await page.goto('/')
  await open(page)
  const s = sheet(page)
  await s.getByRole('button', { name: 'Vacation' }).click()
  await s.getByRole('button', { name: 'Tue 29 Dec' }).click()
  await s.getByRole('button', { name: 'Thu 31 Dec' }).click()
  await s.getByRole('button', { name: 'Pause 4 habits' }).click()
  const off = page.getByRole('region', { name: 'Time off' })
  await expect(off).toContainText('Vacation starts Tue 29 Dec')
  await expect(off).toContainText('4 habits paused 29 Dec to 31 Dec')
  // Today is untouched, and can still be a rest day.
  await expect(page.getByRole('region', { name: 'Day verdict' })).toContainText('of 6 done')
  await expect(page.getByRole('button', { name: 'Rest or time off', exact: true })).toBeVisible()
  await off.getByRole('button', { name: 'Change', exact: true }).click()
  await expect(s).toContainText('Tue 29 Dec to Thu 31 Dec · 3 days')
  await s.getByRole('button', { name: 'Remove this time off' }).click()
  await expect(off).toHaveCount(0)
})

test('one habit from its menu, and counting it again', async ({ page }) => {
  await seed(page)
  await page.goto('/habits')
  await page.getByRole('button', { name: `${CALM} options` }).click()
  await page.getByRole('button', { name: 'Rest or time off…' }).click()
  await counts(page, [LEARN, SLEEP, PHONE])
  await sheet(page).getByRole('button', { name: 'Pause 3 habits' }).click()
  const row = page
    .getByRole('region', { name: 'Today' })
    .getByRole('listitem')
    .filter({ hasText: CALM })
  await expect(row).toContainText('On hold')
  await page.getByRole('button', { name: `${CALM} options` }).click()
  await page.getByRole('button', { name: 'Count it today' }).click()
  await expect(row.getByRole('button', { name: `${CALM}, mark done` })).toBeVisible()
  // The heatmap keeps a paused day apart from a missed one.
  await page.getByRole('region', { name: 'Today' }).getByRole('button', { name: MOVE }).click()
  await expect(
    page.getByRole('dialog', { name: MOVE }).getByTitle('2026-12-26: paused'),
  ).toBeVisible()
})

test('the review asks only about what counts, and offers a workout done anyway', async ({
  page,
}, info) => {
  await seed(page, { at: '2026-12-26T20:30:00', trained: true })
  await page.goto('/review')
  await open(page)
  const s = sheet(page)
  await s.getByRole('button', { name: 'Vacation' }).click()
  await s.getByRole('button', { name: 'Today' }).click()
  await s.getByRole('button', { name: 'Pause 4 habits' }).click()
  await expect(page.getByRole('heading', { name: 'On vacation · 4' })).toBeVisible()
  await expect(page.getByText('You trained today: 48 min')).toBeVisible()
  await expect(page.getByText(`${EAT}, ${LEARN} and ${PHONE} are paused too.`)).toBeVisible()
  await expect(page.getByRole('button', { name: `${CALM}, done` })).toBeVisible()
  await expect(page.getByRole('button', { name: `${LEARN}, done` })).toHaveCount(0)
  await shot(page, SHOTS, 'lab-review', info.project.use.viewport?.width ?? 0)
  await page.getByRole('button', { name: `Count ${MOVE}` }).click()
  await expect(page.getByRole('heading', { name: 'On vacation · 3' })).toBeVisible()
  await page.getByRole('button', { name: `${CALM}, done` }).click()
  await page.getByRole('button', { name: 'Close the day' }).click()
  await expect(page.getByRole('heading', { name: 'Day won' }).first()).toBeVisible()
  await expect(page.getByText('3 of 3 done.')).toBeVisible()
})
