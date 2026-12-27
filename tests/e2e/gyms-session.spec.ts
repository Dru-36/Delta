import { expect, test, type Page } from '@playwright/test'

// A live workout compares only with workouts at its own gym: Previous at City Gym is City Gym's last time,
// even when a lighter Corner Gym session came in between; switching gym switches what it compares
// with; and a gym with no history says it's the first time there.
async function seed(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('tracker')
      r.onsuccess = () => ok(r.result)
    })
    // The exercise library seeds itself as the app starts: wait for it.
    let exercises: { id: string; name: string }[] = []
    while (!exercises.some((e) => e.name === 'Bench Press (Barbell)')) {
      exercises = await new Promise((ok) => {
        const q = db.transaction('exercise').objectStore('exercise').getAll()
        q.onsuccess = () => ok(q.result)
      })
      if (!exercises.some((e) => e.name === 'Bench Press (Barbell)')) await new Promise((ok) => setTimeout(ok, 100))
    }
    const bench = exercises.find((e) => e.name === 'Bench Press (Barbell)')!.id
    const now = new Date().toISOString()
    const base = { user_id: 'local', created_at: now, updated_at: now, deleted_at: null, synced_at: null }
    const tx = db.transaction(['gym', 'workout_session', 'session_exercise', 'session_set'], 'readwrite')
    const put = (store: string, row: object) => tx.objectStore(store).put({ ...base, ...row })
    put('gym', { id: 'gym-cityGym', name: 'City Gym', sort_order: 0, archived: false, bar_kg: null, plates_kg: null })
    put('gym', { id: 'gym-cornerGym', name: 'Corner Gym', sort_order: 1, archived: false, bar_kg: null, plates_kg: null })
    put('gym', { id: 'gym-new', name: 'Hotel gym', sort_order: 2, archived: false, bar_kg: null, plates_kg: null })
    const day = (back: number) => new Date(Date.now() - back * 86_400_000)
    const workout = (id: string, gym: string | null, back: number, kg: number | null, finished: boolean) => {
      const start = day(back)
      put('workout_session', { id, routine_id: null, gym_id: gym, started_at: start.toISOString(), finished_at: finished ? new Date(start.getTime() + 3_600_000).toISOString() : null, note: null })
      put('session_exercise', { id: `${id}-se`, session_id: id, exercise_id: bench, sort_order: 0, superset_group: null, note: null })
      put('session_set', { id: `${id}-s1`, session_exercise_id: `${id}-se`, set_number: 1, set_type: 'normal', weight_kg: kg, reps: kg === null ? null : 10, duration_seconds: null, distance_km: null, completed_at: kg === null ? null : start.toISOString(), rir: null })
    }
    workout('w-cityGym', 'gym-cityGym', 7, 45, true)
    workout('w-cornerGym', 'gym-cornerGym', 3, 35, true)
    workout('w-now', 'gym-cityGym', 0, null, false)
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  })
  await page.goto('/workout/session')
}

test('Previous comes from the workout’s gym, and switching gym switches it', async ({ page }) => {
  await seed(page)
  const chip = page.getByRole('button', { name: 'Gym: City Gym. Change gym' })
  await expect(chip).toBeVisible()
  const card = page.getByTestId('exercise-card').first()
  await expect(card.getByTestId('last-time')).toHaveText('Last at City Gym · 45 × 10')
  await expect(card).toContainText('45 × 10')
  await expect(card).not.toContainText('35 × 10')

  await chip.click()
  await page.getByRole('radio', { name: 'Corner Gym' }).click()
  await expect(page.getByRole('button', { name: 'Gym: Corner Gym. Change gym' })).toBeVisible()
  await expect(card.getByTestId('last-time')).toHaveText('Last at Corner Gym · 35 × 10')
  await expect(card).not.toContainText('45 × 10')
})

test('the first time at a gym, Previous is blank and the card says so', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Gym: City Gym. Change gym' }).click()
  await page.getByRole('radio', { name: 'Hotel gym' }).click()
  const card = page.getByTestId('exercise-card').first()
  await expect(card.getByTestId('first-at-gym')).toContainText('First time at Hotel gym')
  await expect(card).toContainText('Not done at Hotel gym yet')
  await expect(card).not.toContainText('45 × 10')
  await expect(card).not.toContainText('35 × 10')
})
