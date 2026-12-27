/** Days off against a real (in-memory) database: marking, scoring, ending, undoing and limits. */
import { beforeEach, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import { currentStreak } from '../features/habits/habitMetrics'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { evaluateAutoHabits } from './autoTicks'
import {
  applyDayOffs,
  countAsDone,
  countHabitDay,
  endDayOff,
  listDayOffs,
  restUsedInWeek,
  saveDayOff,
} from './dayOffs'
import { getDay, habitScore, pauseDay, rescoreDay, scoreFinishedDays, unpauseDay } from './days'
import { createHabit, markHabitMissed, toggleBooleanLog } from './habits'
import { allHabits, allLogs, findLog, saveDay } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'

const TODAY = todayISODate()
const ago = (n: number) => shiftISODate(TODAY, -n)
const NOON = new Date(`${TODAY}T12:00:00`)

let db: TrackerDB
let move = ''
let read = ''

const day = (date: string) => saveDay({ date, nonNegotiables: [], safeToSpendPaise: 0, misses: [] })
const steps = (date: string, n: number) =>
  db.health_day.put({
    id: `h-${date}`,
    user_id: 'user-1',
    created_at: `${date}T00:00:00Z`,
    updated_at: `${date}T00:00:00Z`,
    deleted_at: null,
    synced_at: null,
    date,
    steps: n,
    fetched_at: new Date().toISOString(),
  } as never)
const streak = async (id: string) =>
  currentStreak(
    (await allHabits()).find((h) => h.id === id)!,
    (await allLogs()).filter((l) => l.habitId === id),
    TODAY,
  )

beforeEach(async () => {
  db = freshLifeDb()
  move = await createHabit({
    name: 'Move',
    type: 'boolean',
    frequency: { type: 'daily' },
    auto: { source: 'steps', goal: 7500 },
  })
  read = await createHabit({ name: 'Read', type: 'boolean', frequency: { type: 'daily' } })
  for (const id of [move, read]) await setCreatedAt(db, id, `${ago(20)}T08:00:00.000Z`)
  await day(ago(10))
})

describe('a day off today', () => {
  it('leaves the count, so the rest can win the day, and keeps the streak', async () => {
    await toggleBooleanLog(move, ago(1), 'user')
    await toggleBooleanLog(move, ago(2), 'user')
    expect(await streak(move)).toBe(2)
    await saveDayOff({ kind: 'rest', from: TODAY, to: TODAY, habits: [move] })
    expect(await findLog(move, TODAY)).toMatchObject({ excused: 'rest', completed: false })
    expect(await habitScore(TODAY)).toMatchObject({ due: 1, done: 0 })
    await toggleBooleanLog(read, TODAY, 'user')
    expect((await getDay(TODAY))?.verdict).toBe('won')
    expect(await streak(move)).toBe(2)
  })

  it('cannot be ticked by the data, until the owner counts it', async () => {
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move] })
    await steps(TODAY, 9000)
    await evaluateAutoHabits(TODAY)
    expect((await findLog(move, TODAY))?.completed).toBe(false)
    await countAsDone(move, TODAY)
    expect(await findLog(move, TODAY)).toMatchObject({ completed: true, setBy: 'user' })
    await applyDayOffs()
    expect((await findLog(move, TODAY))?.excused).toBeUndefined()
  })

  it('one habit can count again, and stays that way', async () => {
    await saveDayOff({
      kind: 'sick',
      from: TODAY,
      to: shiftISODate(TODAY, 2),
      habits: [move, read],
    })
    await countHabitDay(read, TODAY)
    await applyDayOffs()
    expect((await findLog(read, TODAY))?.excused).toBeUndefined()
    expect((await findLog(move, TODAY))?.excused).toBe('sick')
  })

  it('keeps a habit already done', async () => {
    await toggleBooleanLog(read, TODAY, 'user')
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    expect(await findLog(read, TODAY)).toMatchObject({ completed: true })
  })

  it('pausing everything pauses the day whole, even with a habit already done', async () => {
    await toggleBooleanLog(read, TODAY, 'user')
    const undo = await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    expect((await getDay(TODAY))?.paused).toBe('sick')
    expect((await getDay(TODAY))?.verdict).toBeUndefined()
    expect((await findLog(read, TODAY))?.completed).toBe(true)
    await undo()
    expect((await getDay(TODAY))?.paused).toBeUndefined()
    expect(await habitScore(TODAY)).toMatchObject({ due: 2, done: 1 })
    // Counting one habit again opens it, and so does "Resume today".
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    await countHabitDay(move, TODAY)
    await applyDayOffs()
    expect((await getDay(TODAY))?.paused).toBeUndefined()
    await endDayOff((await listDayOffs())[0]!.id)
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    await unpauseDay(TODAY)
    await applyDayOffs()
    expect((await getDay(TODAY))?.paused).toBeUndefined()
    expect(await listDayOffs()).toEqual([])
  })

  it('"Pause today" and back leaves a day off with habits that count in place', async () => {
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move] })
    await pauseDay(TODAY, 'rest')
    await unpauseDay(TODAY)
    expect(await listDayOffs()).toHaveLength(1)
    expect((await findLog(move, TODAY))?.excused).toBe('sick')
    expect((await findLog(read, TODAY))?.excused).toBeUndefined()
  })

  it('a paused day off is not scored', async () => {
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    expect(await rescoreDay(TODAY)).toBe('paused')
  })

  it('opens a day that was paused whole, so what counts can count', async () => {
    await pauseDay(TODAY, 'sick')
    const undo = await saveDayOff({ kind: 'travel', from: TODAY, to: TODAY, habits: [move] })
    expect((await getDay(TODAY))?.paused).toBeUndefined()
    expect((await findLog(move, TODAY))?.excused).toBe('travel')
    expect((await findLog(read, TODAY))?.excused).toBeUndefined()
    await undo()
    expect((await getDay(TODAY))?.paused).toBe('sick')
    expect((await findLog(read, TODAY))?.excused).toBe('sick')
  })
})

describe('late, ahead and long', () => {
  it('re-decides a day lost only to a paused habit, and undo puts it back', async () => {
    await toggleBooleanLog(read, ago(2), 'user')
    await markHabitMissed(move, ago(2))
    await saveDay({
      ...(await getDay(ago(2)))!,
      date: ago(2),
      nonNegotiables: [],
      safeToSpendPaise: 0,
      misses: [],
      reviewAt: NOON.toISOString(),
    })
    await rescoreDay(ago(2))
    expect((await getDay(ago(2)))?.verdict).toBe('lost')
    const undo = await saveDayOff({ kind: 'injury', from: ago(2), to: ago(2), habits: [move] })
    expect((await getDay(ago(2)))?.verdict).toBe('won')
    await undo()
    expect((await getDay(ago(2)))?.verdict).toBe('lost')
    expect(await findLog(move, ago(2))).toMatchObject({ missed: true })
    expect(await listDayOffs()).toEqual([])
  })

  it('refuses a new one on a closed day', async () => {
    await expect(
      saveDayOff({ kind: 'sick', from: ago(5), to: TODAY, habits: [move] }),
    ).rejects.toThrow('closed')
  })

  it('does nothing before it starts', async () => {
    await saveDayOff({
      kind: 'travel',
      from: shiftISODate(TODAY, 3),
      to: shiftISODate(TODAY, 9),
      habits: [move],
    })
    expect(await allLogs()).toEqual([])
  })

  it('marks days the app was not opened on, then scores them', async () => {
    // Set eight days ago, open-ended; nothing ran since.
    const start = ago(8)
    for (const n of [9]) await toggleBooleanLogOld(move, ago(n))
    await saveDayOff({ kind: 'injury', from: start, to: null, habits: [move, read] }, start)
    await scoreFinishedDays(TODAY, NOON)
    for (const n of [8, 6, 5, 2, 1, 0])
      expect((await findLog(move, ago(n)))?.excused).toBe('injury')
    expect((await getDay(ago(6)))?.verdict).toBeUndefined()
    expect((await getDay(ago(6)))?.paused).toBe('injury')
    expect(await streak(move)).toBe(1)
  })

  it('leaves days alone from before this device has any record', async () => {
    await saveDayOff({ kind: 'injury', from: ago(14), to: null, habits: [move] }, ago(14))
    await db.habit_log.clear()
    expect(await applyDayOffs()).toBe(11) // ten days ago to today
  })
})

describe("I'm back", () => {
  it('ends with yesterday, so today counts again and the days before stay paused', async () => {
    const undo0 = await saveDayOff({
      kind: 'travel',
      from: ago(2),
      to: shiftISODate(TODAY, 5),
      habits: [move],
    })
    expect(undo0).toBeTypeOf('function')
    const [off] = await listDayOffs()
    const undo = await endDayOff(off!.id)
    expect(await listDayOffs()).toMatchObject([{ from: ago(2), to: ago(1) }])
    expect((await findLog(move, TODAY))?.excused).toBeUndefined()
    expect((await findLog(move, ago(1)))?.excused).toBe('travel')
    await undo()
    expect((await listDayOffs())[0]?.to).toBe(shiftISODate(TODAY, 5))
    expect((await findLog(move, TODAY))?.excused).toBe('travel')
  })

  it('removes one that only began today', async () => {
    await saveDayOff({ kind: 'rest', from: TODAY, to: TODAY, habits: [move] })
    await endDayOff((await listDayOffs())[0]!.id)
    expect(await listDayOffs()).toEqual([])
    expect((await findLog(move, TODAY))?.excused).toBeUndefined()
  })
})

describe('changing and overlapping', () => {
  it('a new reason takes over the same day', async () => {
    await saveDayOff({ kind: 'rest', from: TODAY, to: TODAY, habits: [move] })
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    expect(await listDayOffs()).toHaveLength(1)
    expect((await findLog(move, TODAY))?.excused).toBe('sick')
    expect((await findLog(read, TODAY))?.excused).toBe('sick')
  })

  it('a habit flipped back to counting is lifted', async () => {
    await saveDayOff({ kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    const id = (await listDayOffs())[0]!.id
    await saveDayOff({ id, kind: 'sick', from: TODAY, to: TODAY, habits: [move] })
    expect((await findLog(read, TODAY))?.excused).toBeUndefined()
  })
})

describe('the rest limit', () => {
  // The week of a date three weeks ahead, so today's weekday does not matter.
  const monday = (() => {
    const d = shiftISODate(TODAY, 21)
    return shiftISODate(d, -((new Date(`${d}T12:00:00`).getDay() + 6) % 7))
  })()
  const at = (n: number) => shiftISODate(monday, n)

  it('allows two a week, whatever the spelling, and no open-ended rest', async () => {
    await saveDayOff({ kind: 'rest', from: at(0), to: at(1), habits: [move] })
    expect(await restUsedInWeek(at(4))).toBe(2)
    await expect(
      saveDayOff({ kind: 'rest', from: at(3), to: at(3), habits: [move] }),
    ).rejects.toThrow('2 days a week')
    await saveDayOff({ kind: 'rest', from: at(7), to: at(7), habits: [move] })
    await saveDayOff({ kind: 'sick', from: at(3), to: at(6), habits: [move] })
    await expect(
      saveDayOff({ kind: 'rest', from: at(14), to: null, habits: [move] }),
    ).rejects.toThrow('2 days a week')
    // Changing one does not count it against itself.
    const first = (await listDayOffs())[0]!
    await saveDayOff({ id: first.id, kind: 'rest', from: at(0), to: at(1), habits: [read] })
  })
})

/** A tick on a closed day, written straight to the store. */
async function toggleBooleanLogOld(habitId: string, date: string) {
  const { saveHabitLog } = await import('./store')
  await saveHabitLog({ habitId, date, completed: true, loggedAt: `${date}T20:00:00Z` })
}

describe('another reason partway through', () => {
  it('sick for a day on a vacation keeps the vacation on either side', async () => {
    await saveDayOff({ kind: 'travel', from: ago(2), to: shiftISODate(TODAY, 3), habits: [move] })
    const id = (await listDayOffs())[0]!.id
    await saveDayOff({ id, kind: 'sick', from: TODAY, to: TODAY, habits: [move, read] })
    expect((await listDayOffs()).map((o) => [o.kind, o.from, o.to])).toEqual([
      ['travel', ago(2), ago(1)],
      ['sick', TODAY, TODAY],
      ['travel', shiftISODate(TODAY, 1), shiftISODate(TODAY, 3)],
    ])
    expect((await findLog(move, ago(1)))?.excused).toBe('travel')
    expect((await findLog(move, TODAY))?.excused).toBe('sick')
  })
})
