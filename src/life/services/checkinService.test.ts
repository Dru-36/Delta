/** Check-in habits against the repo: setup, logging check-ins, and one log row per day. */
import { beforeAll, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import type { HabitInput } from '../features/habits/types'
import { habitFromRow, habitLogFromRow } from '../rows'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import {
  createHabit,
  setAllCheckins,
  setCheckin,
  setHabitExcused,
  toggleBooleanLog,
  updateHabit,
  upsertHabitLog,
} from './habits'
import { habitLogId } from './store'
import { freshLifeDb } from './testHarness'

// Recounts after a habit edit use the real date, so "today" must be the real today.
// Logging is refused further back than the grace window, so past days are recent ones.
const TODAY = todayISODate()
const ago = (n: number) => shiftISODate(TODAY, -n)

const dietInput = (overrides: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Clean diet',
  type: 'checkins',
  frequency: { type: 'daily' },
  checkins: [
    { id: 'ckd', label: 'Dinner', time: '20:00' },
    { id: 'ckb', label: 'Breakfast ', time: '08:30' },
    { id: 'ckl', label: 'Lunch', time: '13:00' },
  ],
  ...overrides,
})

describe('check-in habits', () => {
  let db: TrackerDB
  let dietId = ''
  let runId = ''

  const logsOf = async (habitId: string) =>
    (await db.habit_log.where('habit_id').equals(habitId).toArray()).map(habitLogFromRow)
  const logOn = async (habitId: string, date: string) =>
    (await logsOf(habitId)).find((row) => row.date === date)

  beforeAll(async () => {
    db = freshLifeDb()
    dietId = await createHabit(dietInput({ requiredCheckins: 2 }))
    runId = await createHabit({ name: 'Run', type: 'boolean', frequency: { type: 'daily' } })
  })

  it('saves the setup in time order with its count', async () => {
    const habit = habitFromRow((await db.habit.get(dietId))!)
    expect(habit.checkins?.map((c) => c.label)).toEqual(['Breakfast', 'Lunch', 'Dinner'])
    expect(habit.requiredCheckins).toBe(2)
  })

  it("refuses a setup that can't work", async () => {
    await expect(createHabit(dietInput({ checkins: [] }))).rejects.toThrow(
      'Add at least one check-in.',
    )
    await expect(createHabit(dietInput({ requiredCheckins: 5 }))).rejects.toThrow(
      'Count it done at 1 to 3',
    )
  })

  it('logs check-ins on one row and completes at the required count', async () => {
    const date = ago(1)
    await setCheckin(dietId, date, 'ckb', 'done')
    expect(await logOn(dietId, date)).toMatchObject({
      value: 1,
      completed: false,
      checkins: { ckb: 'done' },
    })
    await setCheckin(dietId, date, 'ckl', 'missed')
    await setCheckin(dietId, date, 'ckd', 'done')
    const log = await logOn(dietId, date)
    expect(log).toMatchObject({
      value: 2,
      completed: true,
      checkins: { ckb: 'done', ckl: 'missed', ckd: 'done' },
    })
    expect((await logsOf(dietId)).filter((row) => row.date === date)).toHaveLength(1)
    await setCheckin(dietId, date, 'ckd', null)
    expect(await logOn(dietId, date)).toMatchObject({
      value: 1,
      completed: false,
      checkins: { ckb: 'done', ckl: 'missed' },
    })
  })

  it('uses the deterministic id, and writes the log and its outbox entry together', async () => {
    const row = await db.habit_log.get(habitLogId(dietId, ago(1)))
    expect(row).toMatchObject({ habit_id: dietId, date: ago(1) })
    const queued = await db.outbox.toArray()
    expect(queued.some((e) => e.table === 'habit_log' && e.row_id === row?.id)).toBe(true)
  })

  it('updates an existing row for the habit and date, whatever its id', async () => {
    const date = ago(2)
    const base = (await db.habit_log.get(habitLogId(dietId, ago(1))))!
    await db.habit_log.put({
      ...base,
      id: 'arc-row',
      date,
      checkins: {},
      value: 0,
      completed: false,
    })
    await setCheckin(dietId, date, 'ckb', 'done')
    const rows = await db.habit_log.where('[habit_id+date]').equals([dietId, date]).toArray()
    expect(rows.map((r) => r.id)).toEqual(['arc-row'])
    expect(rows[0]).toMatchObject({ value: 1 })
    await setCheckin(dietId, date, 'ckb', null)
  })

  it('writes nothing when clearing a check-in on an unlogged day', async () => {
    await setCheckin(dietId, ago(4), 'ckb', null)
    expect(await logOn(dietId, ago(4))).toBeUndefined()
  })

  it('refuses unknown check-ins and other habit types', async () => {
    await expect(setCheckin(dietId, ago(4), 'nope', 'done')).rejects.toThrow()
    await expect(setCheckin(runId, ago(4), 'ckb', 'done')).rejects.toThrow('no check-ins')
  })

  it('completing takes back an excuse; unexcusing recounts', async () => {
    const date = ago(3)
    await setCheckin(dietId, date, 'ckb', 'done')
    await setCheckin(dietId, date, 'ckl', 'done')
    await setHabitExcused(dietId, date, 'sick')
    expect(await logOn(dietId, date)).toMatchObject({ excused: 'sick', completed: false })
    await setHabitExcused(dietId, date, null)
    expect(await logOn(dietId, date)).toMatchObject({ completed: true, value: 2 })
    expect((await logOn(dietId, date))?.excused).toBeUndefined()
    await setHabitExcused(dietId, date, 'rest')
    await setCheckin(dietId, date, 'ckd', 'done')
    expect((await logOn(dietId, date))?.excused).toBeUndefined()
  })

  it('marks the whole day through setAllCheckins, upsertHabitLog and toggleBooleanLog', async () => {
    const diet = await createHabit(dietInput({ name: 'Clean diet 2' }))
    await setAllCheckins(diet, ago(1), 'done')
    expect(await logOn(diet, ago(1))).toMatchObject({ value: 3, completed: true })
    await upsertHabitLog(diet, ago(2), { completed: false })
    expect(await logOn(diet, ago(2))).toMatchObject({
      value: 0,
      completed: false,
      checkins: { ckb: 'missed', ckl: 'missed', ckd: 'missed' },
    })
    await toggleBooleanLog(diet, ago(3))
    expect((await logOn(diet, ago(3)))?.completed).toBe(true)
    await toggleBooleanLog(diet, ago(3))
    expect(await logOn(diet, ago(3))).toMatchObject({ completed: false, value: 0, checkins: {} })
  })

  it('refuses days outside the grace window', async () => {
    await expect(toggleBooleanLog(runId, ago(5))).rejects.toThrow('older than 4 days')
    await expect(setCheckin(dietId, shiftISODate(TODAY, 1), 'ckb', 'done')).rejects.toThrow(
      "hasn't started",
    )
  })

  it('leaves boolean habits logging as before', async () => {
    await toggleBooleanLog(runId, ago(1))
    const log = await logOn(runId, ago(1))
    expect(log?.completed).toBe(true)
    expect(log?.checkins).toBeUndefined()
  })

  it('recounts today when the required count changes', async () => {
    const id = await createHabit(dietInput({ name: 'Water breaks' }))
    await setCheckin(id, TODAY, 'ckb', 'done')
    await setCheckin(id, TODAY, 'ckl', 'done')
    expect((await logOn(id, TODAY))?.completed).toBe(false)
    await updateHabit(id, dietInput({ name: 'Water breaks', requiredCheckins: 2 }))
    expect((await logOn(id, TODAY))?.completed).toBe(true)
  })
})
