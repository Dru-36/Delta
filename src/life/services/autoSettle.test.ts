/**
 * Auto habits settle at 1 AM the morning after: a Fitbit habit short of its
 * goal, with data fetched after 1 AM, loses the day at once; a stale evening count keeps it waiting;
 * a review closed with only auto habits waiting stays pending; manual habits never lose a day before
 * the grace window ends.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import type { HealthDay } from '../../db/types'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { closeDayReview, daysToFinish, getDay, habitScore, rescoreDay, scoreFinishedDays } from './days'
import { createHabit, toggleBooleanLog } from './habits'
import { saveDay } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'

const TODAY = todayISODate()
const ago = (n: number) => shiftISODate(TODAY, -n)
const at = (date: string, hh: number, mm = 0) => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number)
  return new Date(y, m - 1, d, hh, mm)
}
const MORNING = at(TODAY, 8)
const BASE = { user_id: 'user-1', created_at: '', updated_at: '', deleted_at: null, synced_at: null }

describe('auto habits settling at 1 AM', () => {
  let db: TrackerDB
  let steps: string
  let read: string

  beforeEach(async () => {
    db = freshLifeDb()
    steps = await createHabit({
      name: 'Steps',
      type: 'boolean',
      frequency: { type: 'daily' },
      auto: { source: 'steps', goal: 8000 },
    })
    read = await createHabit({ name: 'Read', type: 'boolean', frequency: { type: 'daily' } })
    for (const id of [steps, read]) await setCreatedAt(db, id, `${ago(8)}T08:00:00.000Z`)
    // The device's first record, so finished days can be scored.
    await saveDay({ date: ago(8), nonNegotiables: [], safeToSpendPaise: 0, misses: [] })
  })

  const health = (date: string, value: number, fetchedAt: Date) =>
    db.health_day.put({
      ...BASE,
      id: `h-${date}`,
      date,
      steps: value,
      fetched_at: fetchedAt.toISOString(),
    } as unknown as HealthDay)

  it('loses yesterday at once when steps fell short and Fitbit synced after 1 AM', async () => {
    await toggleBooleanLog(read, ago(1))
    await health(ago(1), 5980, at(TODAY, 7, 30))
    await scoreFinishedDays(TODAY, MORNING)
    expect(await getDay(ago(1))).toMatchObject({ verdict: 'lost', verdictReason: 'auto habit missed' })
  })

  it('keeps waiting when the only count is from the evening before', async () => {
    await toggleBooleanLog(read, ago(1))
    await health(ago(1), 6240, at(ago(1), 19, 40))
    await scoreFinishedDays(TODAY, MORNING)
    expect((await getDay(ago(1)))?.verdict).toBeUndefined()
    const score = await habitScore(ago(1), MORNING)
    expect(score).toMatchObject({ autoWaiting: 1, autoMissed: 0, toDecide: 0 })
  })

  it('keeps a reviewed day pending while only steps are waiting, then loses it when they settle short', async () => {
    const date = ago(1)
    await toggleBooleanLog(read, date)
    const evening = await habitScore(date, at(date, 21))
    const closed = await closeDayReview({
      date,
      nonNegotiables: [],
      misses: [],
      habitsDue: evening.due,
      habitsDone: evening.done,
      autoWaiting: evening.autoWaiting,
      autoMissed: evening.autoMissed,
    })
    expect(closed.verdict).toBeUndefined()
    expect(closed.reviewAt).toBeTruthy()
    await health(date, 7100, at(TODAY, 7))
    expect(await rescoreDay(date, TODAY, MORNING)).toBe('lost')
  })

  it('leaves a day with only a manual habit open pending until grace ends', async () => {
    await health(ago(1), 9000, at(TODAY, 7))
    await toggleBooleanLog(steps, ago(1))
    await scoreFinishedDays(TODAY, MORNING)
    expect((await getDay(ago(1)))?.verdict).toBeUndefined()
    const open = await daysToFinish(TODAY, { now: MORNING })
    expect(open.find((d) => d.date === ago(1))).toMatchObject({ toDecide: 1, lost: false })
  })

  it('lists an auto-lost day while its manual habit is still open, and flags the day closing tonight', async () => {
    await health(ago(4), 3000, at(ago(3), 7))
    await scoreFinishedDays(TODAY, MORNING)
    expect((await getDay(ago(4)))?.verdict).toBe('lost')
    const row = (await daysToFinish(TODAY, { now: MORNING })).find((d) => d.date === ago(4))
    expect(row).toMatchObject({ lost: true, closesTonight: true, toDecide: 1 })
  })

  it('does not stamp anything before 1 AM', async () => {
    await health(ago(1), 100, at(TODAY, 0, 30))
    await scoreFinishedDays(TODAY, at(TODAY, 0, 30))
    expect((await getDay(ago(1)))?.verdict).toBeUndefined()
  })
})
