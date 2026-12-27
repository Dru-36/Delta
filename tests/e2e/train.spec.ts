import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'

/*
 * The Train home (the week's dashboard over the routines) and a workout in progress as a timeline,
 * in each look. Every number comes from synthetic workouts seeded into this browser's own database.
 */

const SHOTS = 'train-shots'
// Thursday 17 Dec 2026, 18:30: this week runs Monday 14 to Sunday 20.
const NOW = '2026-12-17T18:30:00'

type Lift = [name: string, sets: [kg: number, reps: number][], ticked?: number]

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date(NOW))
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('tracker')
      r.onsuccess = () => ok(r.result)
    })
    // The exercise library seeds itself as the app starts: wait for it.
    let exercises: { id: string; name: string }[] = []
    while (!exercises.some((e) => e.name === 'Triceps Pushdown (Rope)')) {
      exercises = await new Promise((ok) => {
        const q = db.transaction('exercise').objectStore('exercise').getAll()
        q.onsuccess = () => ok(q.result)
      })
      if (!exercises.some((e) => e.name === 'Triceps Pushdown (Rope)'))
        await new Promise((ok) => setTimeout(ok, 100))
    }
    const idOf = (name: string) => exercises.find((e) => e.name === name)!.id
    const stamp = new Date().toISOString()
    const base = {
      user_id: 'local',
      created_at: stamp,
      updated_at: stamp,
      deleted_at: null,
      synced_at: null,
    }
    const tx = db.transaction(
      ['routine', 'routine_exercise', 'workout_session', 'session_exercise', 'session_set'],
      'readwrite',
    )
    const put = (store: string, row: object) => tx.objectStore(store).put({ ...base, ...row })

    const ROUTINES: Record<string, string[]> = {
      push: [
        'Bench Press (Barbell)',
        'Overhead Press (Barbell)',
        'Lateral Raise (Dumbbell)',
        'Triceps Pushdown (Rope)',
      ],
      pull: ['Lat Pulldown (Wide Grip)', 'Bicep Curl (Dumbbell)'],
      legs: ['Back Squat (Barbell)', 'Romanian Deadlift (Barbell)'],
    }
    Object.entries(ROUTINES).forEach(([key, names], i) => {
      put('routine', {
        id: `r-${key}`,
        name: key[0]!.toUpperCase() + key.slice(1),
        weekdays: [],
        sort_order: i,
        archived: false,
        gym_id: null,
      })
      names.forEach((name, j) =>
        put('routine_exercise', {
          id: `r-${key}-${j}`,
          routine_id: `r-${key}`,
          exercise_id: idOf(name),
          sort_order: j,
          superset_group: null,
          planned_sets: [1, 2, 3].map(() => ({
            set_type: 'normal',
            target_reps_min: 8,
            target_reps_max: 12,
            target_kg: null,
          })),
        }),
      )
    })

    const workout = (id: string, at: string, routine: string, lifts: Lift[], finished = true) => {
      const start = new Date(at)
      put('workout_session', {
        id,
        routine_id: `r-${routine}`,
        gym_id: null,
        started_at: start.toISOString(),
        finished_at: finished ? new Date(start.getTime() + 3_600_000).toISOString() : null,
        note: null,
      })
      lifts.forEach(([name, sets, ticked = sets.length], j) => {
        const se = `${id}-${j}`
        put('session_exercise', {
          id: se,
          session_id: id,
          exercise_id: idOf(name),
          sort_order: j,
          superset_group: null,
          note: null,
        })
        sets.forEach(([kg, reps], k) =>
          put('session_set', {
            id: `${se}-${k}`,
            session_exercise_id: se,
            set_number: k + 1,
            set_type: 'normal',
            weight_kg: kg,
            reps,
            duration_seconds: null,
            distance_km: null,
            completed_at:
              k < ticked
                ? new Date(start.getTime() + (j * 4 + k + 1) * 180_000).toISOString()
                : null,
            rir: null,
          }),
        )
      })
    }
    const x = (n: number, kg: number, reps: number) =>
      Array.from({ length: n }, () => [kg, reps] as [number, number])
    const push = (kg: number): Lift[] => [
      ['Bench Press (Barbell)', x(3, kg, 8)],
      ['Overhead Press (Barbell)', x(3, kg * 0.55, 8)],
    ]
    const pull = (kg: number): Lift[] => [
      ['Lat Pulldown (Wide Grip)', x(3, kg, 10)],
      ['Bicep Curl (Dumbbell)', x(3, kg / 4, 12)],
    ]
    const legs = (kg: number): Lift[] => [
      ['Back Squat (Barbell)', x(4, kg, 5)],
      ['Romanian Deadlift (Barbell)', x(3, kg * 0.8, 8)],
    ]

    // Five earlier weeks, building up, then this week: Push, Pull and Legs on Monday to Wednesday.
    const mondays = [
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
    ]
    const loads = [0.8, 0.85, 0.7, 0.9, 0.95, 1]
    mondays.forEach((monday, w) => {
      const day = (n: number) => {
        const d = new Date(`${monday}T07:30:00`)
        d.setDate(d.getDate() + n)
        return d.toISOString()
      }
      const f = loads[w]!
      workout(`w${w}-push`, day(0), 'push', push(Math.round(80 * f)))
      workout(`w${w}-pull`, day(1), 'pull', pull(Math.round(60 * f)))
      if (w !== 2) workout(`w${w}-legs`, day(2), 'legs', legs(Math.round(100 * f)))
    })

    // In progress: Push from 18:05, bench done, overhead press one set in, the raises and pushdowns to come.
    workout(
      'live',
      '2026-12-17T18:05:00',
      'push',
      [
        ['Bench Press (Barbell)', x(3, 82.5, 8)],
        ['Overhead Press (Barbell)', x(3, 45, 8), 1],
        ['Lateral Raise (Dumbbell)', x(3, 10, 15), 0],
        ['Triceps Pushdown (Rope)', x(3, 25, 12), 0],
      ],
      false,
    )
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  })
}

async function chooseLook(page: Page, look: string) {
  await page.goto('/settings')
  await page
    .getByRole('group', { name: 'Look' })
    .getByRole('button', { name: new RegExp(`^${look}`) })
    .click()
}

const LOOKS = [
  { look: 'Lab', file: 'lab', week: 'This week' },
  { look: 'Your body', file: 'body', week: 'This week' },
  { look: 'One number', file: 'number', week: 'This week' },
  { look: 'Roadwork', file: 'roadwork', week: 'Training this week' },
  { look: 'The Chase', file: 'chase', week: 'Nets this week' },
] as const

for (const l of LOOKS) {
  test(`${l.look}: the Train home and a workout in progress`, async ({ page }, info) => {
    const width = info.project.use.viewport?.width ?? 0
    await seed(page)
    if (l.look !== 'Lab') await chooseLook(page, l.look)

    // The Train home: tabs, the workout in progress, then the week.
    await page.goto('/workout')
    const tabs = page.getByRole('navigation', { name: 'Train' })
    await expect(tabs.getByRole('link', { name: 'Routines' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(page.getByRole('link', { name: 'Resume workout: Push' })).toContainText('25:00')

    const week = page.getByRole('region', { name: 'This week', exact: true })
    await expect(week).toContainText(l.week)
    // 3 × 80 × 8 + 3 × 44 × 8 + 3 × 60 × 10 + 3 × 15 × 12 + 4 × 100 × 5 + 3 × 80 × 8 = 9,236 kg,
    // against 8,774 kg last week: up 5%. The workout in progress doesn't count yet.
    await expect(page.getByTestId('week-volume')).toHaveText('9,236')
    await expect(page.getByTestId('week-change')).toContainText('+5%')
    await expect(week.getByText('3', { exact: true }).first()).toBeVisible()
    await expect(week).toContainText('sessions')

    const muscles = page.getByRole('region', { name: 'Muscles this week' })
    for (const group of ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms'])
      await expect(muscles).toContainText(group)
    await expect(muscles).not.toContainText('Core')

    const routines = page.getByRole('region', { name: 'Routines', exact: true })
    await expect(routines).toContainText('4 exercises · last done 3 days ago')
    await expect(routines).toContainText('2 exercises · last done yesterday')
    await expect(routines.getByRole('button', { name: 'Start Push' })).toBeVisible()
    await expect(routines.getByRole('button', { name: '+ New routine' })).toBeVisible()
    // A workout is in progress, so there's no empty start.
    await expect(routines.getByRole('button', { name: 'Start empty' })).toHaveCount(0)
    await shot(page, SHOTS, `${l.file}-home`, width)

    // The workout: full screen, one Finish, a timeline with the current exercise open.
    await page.getByRole('link', { name: 'Resume workout: Push' }).click()
    await expect(page).toHaveURL(/\/workout\/session$/)
    await expect(page.getByRole('navigation', { name: 'Tabs' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ask' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Finish/ })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Discard workout' })).toHaveCount(0)

    const steps = page.getByRole('list', { name: 'Exercises' }).getByRole('listitem')
    await expect(steps).toHaveCount(4)
    await expect(steps.nth(0)).toContainText('Bench Press (Barbell)')
    await expect(steps.nth(0)).toContainText('3 sets · 82.5 × 8 · done')
    await expect(steps.nth(1).getByTestId('set-row')).toHaveCount(3)
    await expect(steps.nth(1).getByRole('button', { name: 'Untick set 1' })).toBeVisible()
    await expect(steps.nth(2)).toContainText('3 sets')
    await expect(page.getByTestId('set-row')).toHaveCount(3)
    await shot(page, SHOTS, `${l.file}-session`, width)

    // Tapping an exercise to come opens it instead; the ✕ menu holds Discard.
    await steps
      .nth(2)
      .getByRole('button', { name: /Lateral Raise/ })
      .click()
    await expect(steps.nth(2).getByRole('button', { name: 'Tick set 1' })).toBeVisible()
    await expect(steps.nth(1).getByTestId('set-row')).toHaveCount(0)
    await page.getByRole('button', { name: 'Workout menu' }).click()
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'Discard workout' }),
    ).toBeVisible()
  })
}
