/** Habit lifecycle, settings and the live reads (queries.ts hooks' underlying reads via the services). */
import { beforeEach, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { ensureDay, getDay, pauseDay, unpauseDay } from './days'
import {
  archiveHabit,
  createHabit,
  listActiveHabits,
  markHabitMissed,
  MAX_ACTIVE_HABITS,
  reorderHabits,
  unarchiveHabit,
  upsertHabitLog,
} from './habits'
import { ensureSettings, getSettings, updateSettings } from './settings'
import { habitLogId, lifeDayId } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'

const TODAY = todayISODate()

describe('habit lifecycle', () => {
  let db: TrackerDB
  beforeEach(() => {
    db = freshLifeDb()
  })
  const make = (name: string) =>
    createHabit({ name, type: 'boolean', frequency: { type: 'daily' } })

  it('appends, archives, restores and reorders, queueing each write', async () => {
    const a = await make('A')
    const b = await make('B')
    expect((await listActiveHabits()).map((h) => h.name)).toEqual(['A', 'B'])
    await reorderHabits([b, a])
    expect((await listActiveHabits()).map((h) => h.name)).toEqual(['B', 'A'])
    await archiveHabit(a)
    expect((await listActiveHabits()).map((h) => h.name)).toEqual(['B'])
    await unarchiveHabit(a)
    expect(await listActiveHabits()).toHaveLength(2)
    expect((await db.outbox.toArray()).every((e) => e.table === 'habit')).toBe(true)
  })

  it('caps active habits', async () => {
    for (let i = 0; i < MAX_ACTIVE_HABITS; i += 1) await make(`H${i}`)
    await expect(make('one more')).rejects.toThrow('Archive one to add another')
  })

  it('writes one log row and one day row per key, with deterministic ids', async () => {
    const id = await make('Water')
    await upsertHabitLog(id, TODAY, { completed: true })
    await upsertHabitLog(id, TODAY, { completed: false })
    expect(await db.habit_log.toArray()).toMatchObject([
      { id: habitLogId(id, TODAY), completed: false },
    ])
    const day = await ensureDay(TODAY)
    expect(day.id).toBe(lifeDayId(TODAY))
    expect(await ensureDay(TODAY)).toEqual(day)
    expect(await db.life_day.count()).toBe(1)
  })

  it('marks a habit missed and a whole day paused, then takes the pause back', async () => {
    const id = await make('Water')
    const yesterday = shiftISODate(TODAY, -1)
    await setCreatedAt(db, id, `${shiftISODate(TODAY, -3)}T08:00:00.000Z`)
    await markHabitMissed(id, yesterday)
    expect(await db.habit_log.get(habitLogId(id, yesterday))).toMatchObject({ missed: true })
    await pauseDay(yesterday, 'rest')
    expect(await getDay(yesterday)).toMatchObject({ paused: 'rest' })
    expect(await db.habit_log.get(habitLogId(id, yesterday))).toMatchObject({
      excused: 'rest',
      missed: null,
    })
    await unpauseDay(yesterday)
    expect((await getDay(yesterday))?.paused).toBeUndefined()
    expect((await db.habit_log.get(habitLogId(id, yesterday)))?.excused).toBeNull()
  })
})

describe('settings', () => {
  beforeEach(() => {
    freshLifeDb()
  })

  it('creates one row with defaults, merges updates, and never stores the Ask key', async () => {
    const db = freshLifeDb()
    expect(await ensureSettings()).toMatchObject({ currency: 'INR', reviewStartHour: 20 })
    await updateSettings({ creed: 'Show up.', askKey: 'secret' })
    expect(await getSettings()).toMatchObject({ creed: 'Show up.' })
    const rows = await db.life_settings.toArray()
    expect(rows).toHaveLength(1)
    expect(JSON.stringify(rows[0])).not.toContain('secret')
  })
})
