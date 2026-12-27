/**
 * Logging late: a finished day stays open for GRACE_DAYS. While open and incomplete it is pending
 * (no verdict, the run on hold); logging its habits decides it as if logged on time. Once the
 * window closes, it is scored from whatever was logged, and nothing older can be logged.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import { wonRun } from '../data/dayRules'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import {
  closeDayReview,
  daysToFinish,
  getDay,
  lateDayLine,
  rescoreOpenDays,
  scoreFinishedDays,
} from './days'
import { createHabit, setHabitExcused, toggleBooleanLog } from './habits'
import { allDays, saveDay, saveHabitLog } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'

const TODAY = todayISODate()
const MORNING = new Date(`${TODAY}T09:00:00`)
const ago = (n: number) => shiftISODate(TODAY, -n)
const run = async () => wonRun(await allDays(), TODAY)

describe('logging a day late', () => {
  let db: TrackerDB
  let water = ''

  beforeAll(async () => {
    db = freshLifeDb()
    await saveDay({ date: ago(8), nonNegotiables: [], safeToSpendPaise: 0, misses: [] })
    water = await createHabit({ name: 'Water', type: 'boolean', frequency: { type: 'daily' } })
    await setCreatedAt(db, water, `${ago(7)}T08:00:00.000Z`)
    // Done on time 7, 6 and 5 days ago; nothing logged for the last four days.
    for (const n of [7, 6, 5])
      await saveHabitLog({
        habitId: water,
        date: ago(n),
        completed: true,
        loggedAt: `${ago(n)}T20:00:00.000Z`,
      })
    await scoreFinishedDays(TODAY, MORNING)
  })

  it('leaves unlogged days in grace pending, and wins complete days', async () => {
    expect((await getDay(ago(5)))?.verdict).toBe('won')
    for (const n of [4, 3, 2, 1]) expect((await getDay(ago(n)))?.verdict).toBeUndefined()
  })

  it('holds the run over pending days instead of breaking it', async () => {
    expect(await run()).toBe(3)
  })

  it('lists the days still to finish, oldest first', async () => {
    expect((await daysToFinish(TODAY)).map((day) => day.date)).toEqual([
      ago(4),
      ago(3),
      ago(2),
      ago(1),
    ])
  })

  it('wins a day as soon as its habits are logged late, and extends the run', async () => {
    await toggleBooleanLog(water, ago(2))
    expect((await getDay(ago(2)))?.verdict).toBe('won')
    expect(await run()).toBe(4)
    expect(await lateDayLine(ago(2), TODAY)).toMatch(/is won\. Run: 4 days\./)
  })

  it('turns a reviewed lost day to won when the missed habit is logged, dropping its miss reason', async () => {
    await closeDayReview({
      date: ago(3),
      nonNegotiables: [],
      misses: [{ kind: 'habit', refId: water, reason: 'no_time' }],
      habitsDue: 1,
      habitsDone: 0,
    })
    expect((await getDay(ago(3)))?.verdict).toBe('lost')
    await toggleBooleanLog(water, ago(3))
    const day = await getDay(ago(3))
    expect(day?.verdict).toBe('won')
    expect(day?.misses).toEqual([])
  })

  it('re-decides a day when one of its habits is set aside', async () => {
    await setHabitExcused(water, ago(4), 'sick')
    // Nothing is due any more: not a day to finish, and never a loss.
    expect((await daysToFinish(TODAY)).map((day) => day.date)).not.toContain(ago(4))
    expect((await getDay(ago(4)))?.verdict).toBeUndefined()
  })

  it('refuses to log a day whose grace window has closed', async () => {
    await expect(toggleBooleanLog(water, ago(5))).rejects.toThrow('older than 4 days')
  })

  it('keeps a reviewed loss lost while the habit is still not done', async () => {
    await closeDayReview({
      date: ago(1),
      nonNegotiables: [],
      misses: [{ kind: 'habit', refId: water, reason: 'forgot' }],
      habitsDue: 1,
      habitsDone: 0,
    })
    await rescoreOpenDays(TODAY)
    expect((await getDay(ago(1)))?.verdict).toBe('lost')
  })

  it('scores a day lost once it leaves the window unlogged', async () => {
    // Five days from now, yesterday is long closed; a day left pending is stamped from its logs.
    await db.life_day.update((await getDay(ago(1)))!.id as string, {
      verdict: null,
      review_at: null,
    })
    const later = shiftISODate(TODAY, 4)
    await scoreFinishedDays(later, new Date(`${later}T09:00:00`))
    expect((await getDay(ago(1)))?.verdict).toBe('lost')
  })
})
