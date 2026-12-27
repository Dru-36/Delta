import { expect, type Page } from '@playwright/test'

/*
 * Seed for the evening review's sentence (review-sentence.spec.ts): synthetic habits, logs, nights
 * and days in this browser's own database.
 */

export const TODAY = '2026-12-19'
export const IDS = { read: 'h-read-e2e', stretch: 'h-stretch-e2e', walk: 'h-walk-e2e' }

/**
 * Three daily habits; earlier days all done except Read on Mon 7 and Mon 14 Dec (after short
 * nights); last night `sleepToday` minutes asleep.
 */
export async function seedSentence(page: Page, sleepToday: number) {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(
    async ({ ids, today, sleepToday }) => {
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        const r = indexedDB.open('tracker')
        r.onsuccess = () => ok(r.result)
        r.onerror = () => fail(r.error)
      })
      const now = new Date().toISOString()
      const base = {
        user_id: 'local',
        created_at: '2026-11-25T09:00:00.000Z',
        updated_at: now,
        deleted_at: null,
        synced_at: null,
      }
      const habits = [
        { id: ids.read, name: 'Read 20 min' },
        { id: ids.stretch, name: 'Stretch' },
        { id: ids.walk, name: 'Walk 30 min' },
      ]
      const tx = db.transaction(['habit', 'habit_log', 'health_day', 'life_day'], 'readwrite')
      habits.forEach((h, i) =>
        tx.objectStore('habit').put({
          ...base,
          id: h.id,
          name: h.name,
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
          auto: null,
          sort_order: i,
          archived_at: null,
          sample: false,
        }),
      )
      const iso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const missedDays = new Set(['2026-12-07', '2026-12-14'])
      const health = (date: string, minutes: number) =>
        tx.objectStore('health_day').put({
          ...base,
          id: `hd-${date}`,
          date,
          source: 'google_health',
          fetched_at: `${date}T08:00:00`,
          sleep_start: null,
          sleep_end: null,
          sleep_minutes_asleep: minutes,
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
          steps: null,
          active_zone_minutes: null,
          vo2_max: null,
        })
      for (let d = new Date(2026, 11, 1); iso(d) < today; d.setDate(d.getDate() + 1)) {
        const date = iso(d)
        const missed = missedDays.has(date)
        for (const h of habits) {
          const readMissed = missed && h.id === ids.read
          tx.objectStore('habit_log').put({
            ...base,
            id: `log-${h.id}-${date}`,
            habit_id: h.id,
            date,
            completed: !readMissed,
            excused: null,
            missed: readMissed ? true : null,
            value: null,
            checkins: null,
            note: null,
            set_by: null,
            logged_at: `${date}T09:30:00`,
            sample: false,
          })
        }
        health(date, missed ? 320 : 470)
        tx.objectStore('life_day').put({
          ...base,
          id: `day-${date}`,
          date,
          plan_at: null,
          non_negotiables: [],
          safe_to_spend_paise: 0,
          review_at: `${date}T21:30:00.000Z`,
          misses: missed
            ? [
                date === '2026-12-07'
                  ? { kind: 'habit', refId: ids.read, reason: 'body', detail: 'slept_badly' }
                  : { kind: 'habit', refId: ids.read, reason: 'unsaid' },
              ]
            : [],
          verdict: missed ? 'lost' : 'won',
          verdict_reason: null,
          paused: null,
          unscored: null,
          prior_verdict: null,
          sample: false,
        })
      }
      health(today, sleepToday)
      await new Promise((ok, fail) => {
        tx.oncomplete = ok
        tx.onerror = fail
      })
      db.close()
    },
    { ids: IDS, today: TODAY, sleepToday },
  )
}
