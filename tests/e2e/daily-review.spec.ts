import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'

/*
 * The daily review: its groups (needs you, still syncing, settled, done), closing with a habit
 * still waiting on Fitbit, the Today band and the Habits badge. Every row is synthetic and seeded
 * into this browser's own database; the clock is fixed.
 */

type Seed = {
  /** The fixed "today" (YYYY-MM-DD) and the dates of the open days relative to it. */
  today: string
  dates: Record<number, string>
  /** For each day back, the habits left undone (by name). */
  undone: Record<number, string[]>
  todaySteps: number
  /** When Fitbit data for each date was fetched. */
  fetchedAt: string
  /** When this device last synced Fitbit. */
  syncedAt: string
  /** Steps on the day before today, for the morning case. */
  yesterdaySteps?: number
  /** Yesterday already stamped lost to its auto habit (see the note on the morning seed). */
  yesterdayLost?: boolean
  /** Gym becomes "Morning Workout": a workout (finished today at 07:10) and 7,500 steps. */
  combo?: boolean
}

async function seed(page: Page, s: Seed) {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(async (s) => {
    const db = await new Promise<IDBDatabase>((ok, fail) => {
      const r = indexedDB.open('tracker')
      r.onsuccess = () => ok(r.result)
      r.onerror = () => fail(r.error)
    })
    const now = new Date().toISOString()
    const base = (created = now) => ({
      user_id: 'local',
      created_at: created,
      updated_at: now,
      deleted_at: null,
      synced_at: null,
    })
    const created = '2026-11-01T09:00:00.000Z'
    const habits = [
      {
        id: crypto.randomUUID(),
        name: 'Read 20 min',
        type: 'boolean',
        target: null,
        unit: null,
        auto: null,
      },
      {
        id: crypto.randomUUID(),
        name: 'Water 3 L',
        type: 'quantity',
        target: 3,
        unit: 'L',
        auto: null,
      },
      {
        id: crypto.randomUUID(),
        name: 'Steps 8,000',
        type: 'boolean',
        target: null,
        unit: null,
        auto: { source: 'steps', goal: 8000 },
      },
      s.combo
        ? {
            id: crypto.randomUUID(),
            name: 'Morning Workout',
            type: 'boolean',
            target: null,
            unit: null,
            auto: { source: 'workout', and: [{ source: 'steps', goal: 7500 }] },
          }
        : {
            id: crypto.randomUUID(),
            name: 'Gym',
            type: 'boolean',
            target: null,
            unit: null,
            auto: { source: 'workout' },
          },
    ]
    const tx = db.transaction(
      ['habit', 'habit_log', 'health_day', 'life_day', 'meta', 'workout_session'],
      'readwrite',
    )
    if (s.combo)
      tx.objectStore('workout_session').put({
        ...base(),
        id: crypto.randomUUID(),
        routine_id: null,
        gym_id: null,
        started_at: new Date(`${s.today}T06:10:00`).toISOString(),
        finished_at: new Date(`${s.today}T07:10:00`).toISOString(),
        note: null,
      })
    habits.forEach((h, i) =>
      tx.objectStore('habit').put({
        ...base(created),
        id: h.id,
        name: h.name,
        description: null,
        icon: null,
        color: null,
        type: h.type,
        target_value: h.target,
        unit: h.unit,
        frequency: { type: 'daily' },
        goal_id: null,
        identity: null,
        checkins: null,
        required_checkins: null,
        miss_reasons: null,
        private: null,
        auto: h.auto,
        sort_order: i,
        archived_at: null,
        sample: false,
      }),
    )
    const log = (
      habitId: string,
      date: string,
      completed: boolean,
      value: number | null,
      auto: boolean,
    ) =>
      tx.objectStore('habit_log').put({
        ...base(),
        id: crypto.randomUUID(),
        habit_id: habitId,
        date,
        completed,
        excused: null,
        missed: null,
        value,
        checkins: null,
        note: null,
        set_by: auto ? 'auto' : null,
        logged_at: `${date}T09:30:00`,
        sample: false,
      })
    // Open days: everything done except what `undone` lists.
    for (const [back, date] of Object.entries(s.dates)) {
      const skip = s.undone[Number(back)] ?? []
      for (const h of habits) {
        if (skip.includes(h.name)) continue
        log(h.id, date, true, h.target, Boolean(h.auto))
      }
    }
    // One old, won day: the day scoring starts from the first day on record.
    tx.objectStore('life_day').put({
      ...base(),
      id: crypto.randomUUID(),
      date: '2026-12-01',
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
      sample: false,
    })
    if (s.yesterdayLost) {
      tx.objectStore('life_day').put({
        ...base(),
        id: crypto.randomUUID(),
        date: s.dates[1]!,
        plan_at: null,
        non_negotiables: [],
        safe_to_spend_paise: 0,
        review_at: null,
        misses: [],
        verdict: 'lost',
        verdict_reason: 'auto habit missed',
        paused: null,
        unscored: null,
        prior_verdict: null,
        sample: false,
      })
    }
    // Today: the gym ticked itself at 07:10 (with steps too, Morning Workout waits on them).
    if (!s.combo) log(habits[3]!.id, s.today, true, null, true)
    const health = (date: string, steps: number) =>
      tx.objectStore('health_day').put({
        ...base(),
        id: crypto.randomUUID(),
        date,
        source: 'google_health',
        fetched_at: s.fetchedAt,
        sleep_start: null,
        sleep_end: null,
        sleep_minutes_asleep: null,
        sleep_minutes_awake: null,
        sleep_minutes_in_period: null,
        sleep_deep_minutes: null,
        sleep_light_minutes: null,
        sleep_rem_minutes: null,
        sleep_awake_minutes: null,
        sleep_efficiency_pct: null,
        hrv_ms: null,
        hrv_deep_ms: null,
        resting_hr: null,
        breathing_rate: null,
        spo2_pct: null,
        skin_temp_c: null,
        skin_temp_baseline_c: null,
        skin_temp_sd_c: null,
        zone_light_min: null,
        zone_moderate_min: null,
        zone_vigorous_min: null,
        zone_peak_min: null,
        steps,
        active_zone_minutes: null,
        vo2_max: null,
      })
    health(s.today, s.todaySteps)
    if (s.yesterdaySteps !== undefined) health(s.dates[1]!, s.yesterdaySteps)
    tx.objectStore('meta').put({ key: 'healthSync', value: { okAt: s.syncedAt } })
    await new Promise((ok, fail) => {
      tx.oncomplete = ok
      tx.onerror = fail
    })
    db.close()
  }, s)
}

/** Sat 19 Dec 20:30: Read and Water to decide, Steps syncing, Gym done; Tue 15 closes tonight, Thu 17 open. */
const EVENING: Seed = {
  today: '2026-12-19',
  dates: { 1: '2026-12-18', 2: '2026-12-17', 3: '2026-12-16', 4: '2026-12-15' },
  undone: { 4: ['Read 20 min'], 2: ['Water 3 L'] },
  todaySteps: 6240,
  fetchedAt: '2026-12-19T19:40:00',
  syncedAt: '2026-12-19T19:40:00',
}

/** Sun 20 Dec 08:10: Saturday settled short on steps at 1 AM, with Read and Water still to log. */
const MORNING: Seed = {
  today: '2026-12-20',
  dates: { 1: '2026-12-19', 2: '2026-12-18', 3: '2026-12-17', 4: '2026-12-16' },
  undone: { 1: ['Read 20 min', 'Water 3 L', 'Steps 8,000'], 3: ['Water 3 L'] },
  todaySteps: 0,
  yesterdaySteps: 5980,
  // No seeded verdict: the app stamps Saturday lost as it opens (scoreFinishedDays).
  fetchedAt: '2026-12-20T01:30:00',
  syncedAt: '2026-12-20T01:30:00',
}

const width = (info: { project: { use: { viewport?: { width: number } | null } } }) =>
  info.project.use.viewport?.width ?? 0

test('the band at 20:30 counts only what needs you, and the Habits tab carries the total', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-12-19T20:30:00'))
  await seed(page, EVENING)
  await page.goto('/')
  const tile = page.getByRole('region', { name: 'Day verdict' })
  await expect(tile.getByRole('link', { name: 'Review · 2 need you' })).toHaveText('Review')
  await expect(tile).toContainText('review till 23:00')
  await expect(tile).toContainText('Tue 15 Dec closes tonight')
  await page.evaluate(() => document.fonts.ready)
  await shot(page, 'today-shots', 'lab-today', width(info))
  // The habits, the days to finish and the rest are in the sheet the tile opens.
  await tile.getByRole('button', { name: "Open today's habits" }).click()
  const band = page.getByRole('dialog', { name: "Today's habits" })
  await expect(band.getByText('2 need you · 1 still syncing')).toBeVisible()
  await expect(band.getByText('Finish open days · 2')).toBeVisible()
  await expect(band.getByRole('link', { name: /Tue 15 Dec/ })).toContainText(
    'Closes tonight · 1 to decide',
  )
  await expect(band.getByRole('link', { name: /Thu 17 Dec/ })).toContainText(
    '1 to decide · till Mon',
  )
  // 2 today + 1 on Tue + 1 on Thu.
  await expect(page.getByTestId('habits-badge')).toHaveText('4')
  await shot(page, 'today-shots', 'lab-sheet', width(info))
})

test('the review groups habits and closes with one still waiting on Fitbit', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-12-19T20:30:00'))
  await seed(page, EVENING)
  await page.goto('/review')
  await expect(page.getByRole('heading', { level: 1, name: 'Close the day' })).toBeVisible()
  await expect(page.getByText(/^\d of \d done · open till 23:00$/)).toBeVisible()

  await expect(page.getByRole('heading', { name: 'Needs you · 2' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Still syncing · 1' })).toBeVisible()
  const syncing = page.getByRole('listitem').filter({ hasText: 'Steps 8,000' })
  await expect(syncing).toContainText('6,240')
  await expect(syncing).toContainText('Fitbit synced 19:40')
  await expect(syncing).toContainText('Settles by itself at 1 AM, so you can leave it.')
  // Waiting is the default: neither missed nor set aside.
  await expect(syncing.getByRole('button', { name: 'Steps 8,000, missed' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )

  const done = page.locator('details').filter({ hasText: 'Done · 1' })
  await done.locator('summary').click()
  await expect(done.getByText('Auto')).toBeVisible()

  const close = page.getByRole('button', { name: /to decide|Close the day/ })
  await expect(close).toHaveText('2 to decide')
  await expect(close).toBeDisabled()

  // A quantity habit: the real amount, and reaching the target ticks it.
  const water = page.getByRole('listitem').filter({ hasText: 'Water 3 L' })
  for (let i = 0; i < 5; i += 1) await water.getByRole('button', { name: 'More Water 3 L' }).click()
  await expect(water).toContainText('2.5')
  await expect(close).toHaveText('2 to decide')
  await water.getByRole('button', { name: 'More Water 3 L' }).click()
  await expect(close).toHaveText('1 to decide')

  await page.getByRole('button', { name: 'Read 20 min, done' }).click()
  await expect(close).toHaveText('Close the day · 1 waiting')
  await shot(page, 'review-shots', 'review-2030', width(info))
  await close.click()

  const stamp = page.getByRole('region', { name: 'Waiting stamp' })
  await expect(stamp).toContainText('Waiting on Fitbit')
  await expect(stamp).toContainText('3 of 4 done')
  await expect(stamp).toContainText('If steps reach 8,000 the day is won')
  await expect(stamp).toContainText("it's stamped lost at 1 AM")
  await expect(page.getByText('If the night ends differently')).toBeVisible()
  await shot(page, 'review-shots', 'waiting-stamp', width(info))

  // The real amount was saved, and the day is still open (no verdict yet).
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Day verdict' })).not.toContainText('Day lost')
  await expect(page.getByRole('link', { name: /^Review/ })).toHaveCount(0)
})

test('a miss on a waiting habit closes the day lost, with or without a reason', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-19T21:00:00'))
  await seed(page, EVENING)
  await page.goto('/review')
  await page.getByRole('button', { name: 'Read 20 min, done' }).click()
  await page.getByRole('button', { name: 'Water 3 L, set aside' }).click()
  const close = page.getByRole('button', { name: /to decide|Close the day/ })
  await expect(close).toHaveText('Close the day · 1 waiting')
  await page.getByRole('button', { name: 'Steps 8,000, missed' }).click()
  await expect(close).toHaveText('Close the day')
  await page.getByRole('button', { name: 'More…' }).click()
  await page
    .getByRole('group', { name: 'All reasons' })
    .getByRole('button', { name: 'Forgot' })
    .click()
  await expect(close).toHaveText('Close the day')
  await close.click()
  await expect(
    page.getByRole('region', { name: 'Day verdict' }).getByText('Day lost'),
  ).toBeVisible()
})

test('next morning: settled steps lose the day, open days are listed, the line says so', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-12-20T08:10:00'))
  await seed(page, MORNING)
  await page.goto('/')
  await page.waitForTimeout(1500)
  const tile = page.getByRole('region', { name: 'Day verdict' })
  await expect(tile.getByRole('button', { name: 'Review' })).toBeDisabled()
  await expect(tile).toContainText('review at 20:00')
  await expect(page.getByTestId('habits-badge')).toHaveText('3')
  await shot(page, 'review-shots', 'tile-morning', width(info))
  await tile.getByRole('button', { name: "Open today's habits" }).click()
  const band = page.getByRole('dialog', { name: "Today's habits" })
  await expect(band.getByText('Finish open days · 2')).toBeVisible()
  await expect(band.getByRole('link', { name: /Sat 19 Dec/ })).toContainText('Lost · 2 to log')
  await expect(band.getByRole('link', { name: /Thu 17 Dec/ })).toContainText('1 to decide')
  await expect(band.getByRole('link', { name: /Review ·/ })).toHaveCount(0)
  const overnight = band.getByRole('group', { name: 'Settled overnight' })
  await expect(overnight).toContainText('Sat 19 Dec · Steps 5,980')
  await expect(overnight).toContainText('Lost')
  await shot(page, 'review-shots', 'band-morning', width(info))

  await band.getByRole('link', { name: /Sat 19 Dec/ }).click()
  await expect(page.getByText(/^\d of \d done · closes Wed night$/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Needs you · 2' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Settled · 1' })).toBeVisible()
  await expect(page.getByText('Missed at 1 AM · 5,980 / 8,000')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Earlier days still open' })).toBeVisible()
  await shot(page, 'review-shots', 'review-settled', width(info))
})

test('Roadwork shows the same review button and open days', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-12-19T20:30:00'))
  await seed(page, EVENING)
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: /^Roadwork/ })
    .click()
  await page.goto('/')
  const tile = page.getByRole('region', { name: 'Today’s practice' })
  await expect(tile.getByRole('link', { name: 'Review · 2 need you' })).toHaveText('Review')
  await expect(tile).toContainText('Reflection till 23:00')
  await tile.getByRole('button', { name: "Open today's habits" }).click()
  const card = page.getByRole('dialog', { name: 'Today’s practice' })
  await expect(card.getByText('2 need you · 1 still syncing')).toBeVisible()
  await expect(card.getByRole('link', { name: /Tue 15 Dec/ })).toContainText('Closes tonight')
  await shot(page, 'review-shots', 'band-roadwork', width(info))
})

test('a habit with a workout and steps shows both parts on Today and in the review', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-12-19T20:30:00'))
  await seed(page, { ...EVENING, combo: true })
  await page.goto('/')
  await page.getByRole('button', { name: "Open today's habits" }).click()
  const band = page.getByRole('dialog', { name: "Today's habits" })
  await expect(band.getByText('Workout ✓ · 6,240 / 7,500')).toBeVisible()
  await expect(band.getByText('1 of 2 parts met · 1,260 steps to go')).toBeVisible()
  await shot(page, 'review-shots', 'combo-band', width(info))
  await page.goto('/review')
  const row = page.getByRole('listitem').filter({ hasText: 'Morning Workout' })
  await expect(row.getByText('Done')).toBeVisible()
  await expect(row.getByText('6,240 / 7,500')).toBeVisible()
  await expect(row.getByText(/Ticks when all are met/)).toBeVisible()
  await shot(page, 'review-shots', 'combo-review', width(info))
  await page.goto('/habits')
  await page.getByRole('button', { name: 'Morning Workout options' }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  const sources = page.getByRole('group', { name: 'Ticks itself from' })
  await expect(sources.getByRole('button', { name: 'Workout' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(sources.getByRole('button', { name: 'Steps' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('Ticks only when all of these are met.')).toBeVisible()
  await expect(page.getByLabel('Steps needed')).toHaveValue('7500')
  await shot(page, 'review-shots', 'combo-form', width(info))
})
