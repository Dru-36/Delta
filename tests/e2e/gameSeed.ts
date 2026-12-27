import { mkdirSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

/*
 * Shared by the look specs (roadwork, chase): synthetic rows seeded into this browser's own
 * database, a habit helper and the screenshot helper. Nothing touches real data.
 */

/** Screenshots are taken only when SHOTS_DIR is set (a local folder outside the repo). */
const SHOTS_ROOT = process.env.SHOTS_DIR

/** A full-page screenshot into `$SHOTS_DIR/dir`, as `<name>-<width>.png`. */
export async function shot(page: Page, dir: string, name: string, width: number) {
  if (!SHOTS_ROOT) return
  const SHOTS = `${SHOTS_ROOT}/${dir}`
  mkdirSync(SHOTS, { recursive: true })
  // Let page transitions and the win moment's animation finish.
  await page.waitForTimeout(1000)
  // The page scrolls inside <main>: let it grow so the full-page shot holds everything.
  await page.addStyleTag({
    content:
      'html,body,#root{height:auto!important} main{height:auto!important;overflow:visible!important}',
  })
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true })
}

export async function addHabit(page: Page, name: string) {
  await page.goto('/habits')
  await page.getByRole('link', { name: 'Add habit' }).first().click()
  await page.getByLabel('Name').fill(name)
  await page.getByRole('button', { name: 'Every day' }).click()
  await page.getByRole('button', { name: 'Save habit' }).click()
  await expect(page.getByText(name).first()).toBeVisible()
}

/**
 * Four daily habits made 60 days ago with 40 days of logs (protein the weakest, so it is the week's
 * sparring), past day verdicts making a 6-day run (best 14, one loss on points), and today with two
 * rounds won and two in the ring.
 */
export async function seedFightHistory(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(async () => {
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
    const created = new Date(Date.now() - 60 * 86_400_000).toISOString()
    const habits = [
      { id: crypto.randomUUID(), name: 'Gym', type: 'boolean', target: null, unit: null, rate: 7 },
      {
        id: crypto.randomUUID(),
        name: 'Read 20 min',
        type: 'boolean',
        target: null,
        unit: null,
        rate: 7,
      },
      {
        id: crypto.randomUUID(),
        name: '10k steps',
        type: 'quantity',
        target: 10000,
        unit: 'steps',
        rate: 6,
      },
      {
        id: crypto.randomUUID(),
        name: 'Protein 145 g',
        type: 'quantity',
        target: 145,
        unit: 'g',
        rate: 3,
      },
    ]
    const tx = db.transaction(['habit', 'habit_log', 'life_day', 'health_day'], 'readwrite')
    // A synthetic week from the watch: sleep, heart, steps.
    for (let back = 13; back >= 0; back--) {
      const date = iso(back)
      const prev = iso(back + 1)
      tx.objectStore('health_day').put({
        ...base(),
        id: crypto.randomUUID(),
        date,
        source: 'google_health',
        fetched_at: now,
        sleep_start: `${prev}T23:00:00`,
        sleep_end: `${date}T07:00:00`,
        sleep_minutes_asleep: 432,
        sleep_minutes_awake: 40,
        sleep_minutes_in_period: 480,
        sleep_deep_minutes: 70,
        sleep_light_minutes: 260,
        sleep_rem_minutes: 100,
        sleep_awake_minutes: 40,
        sleep_efficiency_pct: 92,
        hrv_ms: 46,
        hrv_deep_ms: null,
        resting_hr: 58,
        breathing_rate: 14.5,
        spo2_pct: 97,
        skin_temp_c: 33.5,
        skin_temp_baseline_c: 33.5,
        skin_temp_sd_c: 0.2,
        zone_light_min: 300,
        zone_moderate_min: 30,
        zone_vigorous_min: 20,
        zone_peak_min: 5,
        steps: back === 0 ? 6204 : 10400,
        active_zone_minutes: 60,
        vo2_max: null,
      })
    }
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
        auto: null,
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
      at: string,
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
        set_by: null,
        logged_at: at,
        sample: false,
      })
    for (let back = 1; back <= 40; back++) {
      const date = iso(back)
      for (const h of habits) {
        const done = back % 7 < h.rate
        log(h.id, date, done, h.target && done ? h.target : null, `${date}T09:30:00`)
      }
      // A 6-day run (a loss 7 days ago), then two runs of 14 between losses, and one paused day.
      const verdict = back === 7 || back === 22 || back === 37 ? 'lost' : 'won'
      tx.objectStore('life_day').put({
        ...base(),
        id: crypto.randomUUID(),
        date,
        plan_at: null,
        non_negotiables: [],
        safe_to_spend_paise: 0,
        review_at: null,
        misses: [],
        verdict,
        verdict_reason: verdict === 'lost' ? 'habit missed' : null,
        paused: back === 38 ? 'rest' : null,
        unscored: null,
        prior_verdict: null,
        sample: false,
      })
    }
    const today = iso(0)
    const [gym, read, steps, protein] = habits
    log(gym!.id, today, true, null, `${today}T07:10:00`)
    log(read!.id, today, true, null, `${today}T08:30:00`)
    log(steps!.id, today, false, 6204, `${today}T12:00:00`)
    log(protein!.id, today, false, 93, `${today}T13:00:00`)
    await new Promise((ok, fail) => {
      tx.oncomplete = ok
      tx.onerror = fail
    })
    db.close()
  })
}
