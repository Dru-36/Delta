/**
 * Check-in habits: progress, completion and loss, the log fields a change
 * writes, and that streaks and rates see them like any other habit.
 */

import { describe, expect, it } from 'vitest'
import {
  allCheckinsLog,
  checkinCountLabel,
  checkinProgress,
  checkinsProblem,
  habitCheckins,
  newCheckin,
  nextCheckinLog,
  normalizeCheckins,
  recountCheckinLog,
  requiredCheckins,
} from './checkins'
import {
  completionRateInRange,
  currentStreak,
  isLogComplete,
  longestStreak,
  todayProgress,
  todayStatusFromRows,
} from './habitMetrics'
import type { CheckinState, Habit, HabitLog } from './types'

const CHECKINS = [
  { id: 'b', label: 'Breakfast', time: '08:30' },
  { id: 'l', label: 'Lunch', time: '13:00' },
  { id: 'd', label: 'Dinner', time: '20:00' },
]

function diet(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'diet',
    name: 'Clean diet',
    type: 'checkins',
    checkins: CHECKINS,
    frequency: { type: 'daily' },
    sortOrder: 0,
    createdAt: '2026-10-01T00:00:00.000Z',
    ...overrides,
  }
}

/** A day's log as setCheckin would leave it after these marks. */
function dayLog(
  habit: Habit,
  date: string,
  marks: Record<string, CheckinState>,
  extra: Partial<HabitLog> = {},
): HabitLog {
  let fields = { checkins: {} as Record<string, CheckinState>, value: 0, completed: false }
  for (const [id, state] of Object.entries(marks)) fields = nextCheckinLog(habit, fields, id, state)
  return {
    habitId: habit.id as string,
    date,
    ...fields,
    loggedAt: `${date}T21:00:00.000Z`,
    ...extra,
  }
}

describe('setup', () => {
  it('lists check-ins in time order and defaults the count to all of them', () => {
    const habit = diet({ checkins: [CHECKINS[2]!, CHECKINS[0]!, CHECKINS[1]!] })
    expect(habitCheckins(habit).map((c) => c.id)).toEqual(['b', 'l', 'd'])
    expect(requiredCheckins(habit)).toBe(3)
  })

  it('keeps the required count within 1..N', () => {
    expect(requiredCheckins(diet({ requiredCheckins: 2 }))).toBe(2)
    expect(requiredCheckins(diet({ requiredCheckins: 9 }))).toBe(3)
    expect(requiredCheckins(diet({ requiredCheckins: 0 }))).toBe(1)
  })

  it('has no check-ins for other habit types', () => {
    expect(habitCheckins(diet({ type: 'boolean' }))).toEqual([])
  })

  it("says why a setup can't be saved", () => {
    expect(checkinsProblem(CHECKINS, 2)).toBeNull()
    expect(checkinsProblem([], undefined)).toBe('Add at least one check-in.')
    expect(
      checkinsProblem(Array.from({ length: 7 }, (_, i) => newCheckin(`C${i}`, `0${i}:00`))),
    ).toBe('At most 6 check-ins.')
    expect(checkinsProblem([{ id: 'a', label: ' ', time: '08:00' }])).toBe('Name every check-in.')
    expect(checkinsProblem([{ id: 'a', label: 'Snack', time: '08:10' }])).toBe(
      'Use 15-minute steps.',
    )
    expect(
      checkinsProblem([
        { id: 'a', label: 'A', time: '08:00' },
        { id: 'b', label: 'B', time: '08:00' },
      ]),
    ).toBe('Give each check-in its own time.')
    expect(
      checkinsProblem([
        { id: 'a', label: 'A', time: '08:00' },
        { id: 'a', label: 'B', time: '09:00' },
      ]),
    ).not.toBeNull()
    expect(checkinsProblem(CHECKINS, 4)).toBe('Count it done at 1 to 3 check-ins.')
  })

  it('gives new check-ins distinct ids and normalizes labels and order', () => {
    const a = newCheckin('Lunch', '13:00')
    const b = newCheckin('Breakfast ', '08:30')
    expect(a.id).not.toBe(b.id)
    expect(normalizeCheckins([a, b]).map((c) => c.label)).toEqual(['Breakfast', 'Lunch'])
  })
})

describe('checkinProgress', () => {
  it('completes at the required count when it is less than all', () => {
    const habit = diet({ requiredCheckins: 2 })
    const log = dayLog(habit, '2026-11-03', { b: 'done', l: 'done' })
    expect(log.completed).toBe(true)
    expect(log.value).toBe(2)
    const progress = checkinProgress(habit, log)
    expect(progress).toMatchObject({
      done: 2,
      missed: 0,
      total: 3,
      required: 2,
      completed: true,
      lost: false,
    })
    expect(checkinCountLabel(progress)).toBe('2 of 3')
  })

  it('is lost once too many are missed to reach the target', () => {
    const all = diet()
    expect(checkinProgress(all, dayLog(all, '2026-11-03', { b: 'missed' })).lost).toBe(true)
    const two = diet({ requiredCheckins: 2 })
    expect(checkinProgress(two, dayLog(two, '2026-11-03', { b: 'missed' })).lost).toBe(false)
    expect(checkinProgress(two, dayLog(two, '2026-11-03', { b: 'missed', l: 'missed' })).lost).toBe(
      true,
    )
  })

  it('still logs later check-ins after the day is lost', () => {
    const habit = diet()
    const log = dayLog(habit, '2026-11-03', { b: 'missed', l: 'done', d: 'done' })
    expect(checkinProgress(habit, log)).toMatchObject({
      done: 2,
      missed: 1,
      completed: false,
      lost: true,
    })
  })

  it('finds the check-in under way and the next one', () => {
    const habit = diet()
    const log = dayLog(habit, '2026-11-03', { b: 'done' })
    const progress = checkinProgress(habit, log, { minute: 13 * 60 + 10 })
    expect(progress.now?.checkin.id).toBe('l')
    expect(progress.next?.checkin.id).toBe('d')
    const early = checkinProgress(habit, undefined, { minute: 7 * 60 })
    expect(early.now).toBeUndefined()
    expect(early.next?.checkin.id).toBe('b')
  })

  it("uses the day's moved times when given", () => {
    const habit = diet()
    const progress = checkinProgress(habit, undefined, {
      minute: 13 * 60 + 10,
      times: { l: '14:00' },
    })
    expect(progress.items.find((item) => item.checkin.id === 'l')?.time).toBe('14:00')
    expect(progress.now?.checkin.id).toBe('b')
    expect(progress.next?.checkin.id).toBe('l')
  })

  it('ignores states of check-ins the habit no longer has', () => {
    const habit = diet()
    const log: HabitLog = {
      habitId: 'diet',
      date: '2026-11-03',
      completed: false,
      checkins: { gone: 'done', b: 'done' },
      loggedAt: '',
    }
    expect(checkinProgress(habit, log).done).toBe(1)
  })
})

describe('log fields', () => {
  it('clears a check-in with null and recounts', () => {
    const habit = diet({ requiredCheckins: 1 })
    const done = nextCheckinLog(habit, undefined, 'b', 'done')
    expect(done).toEqual({ checkins: { b: 'done' }, value: 1, completed: true })
    expect(nextCheckinLog(habit, done, 'b', null)).toEqual({
      checkins: {},
      value: 0,
      completed: false,
    })
  })

  it("refuses a check-in the habit doesn't have", () => {
    expect(() => nextCheckinLog(diet(), undefined, 'nope', 'done')).toThrow()
  })

  it('keeps stored states of removed check-ins without counting them', () => {
    const habit = diet()
    const fields = nextCheckinLog(habit, { checkins: { gone: 'done' } }, 'b', 'done')
    expect(fields.checkins).toEqual({ gone: 'done', b: 'done' })
    expect(fields.value).toBe(1)
  })

  it('marks every unlogged check-in at once, or clears them all', () => {
    const habit = diet()
    const some = nextCheckinLog(habit, undefined, 'b', 'missed')
    expect(allCheckinsLog(habit, some, 'done')).toEqual({
      checkins: { b: 'missed', l: 'done', d: 'done' },
      value: 2,
      completed: false,
    })
    expect(allCheckinsLog(habit, some, null)).toEqual({ checkins: {}, value: 0, completed: false })
  })

  it('recounts when the required count changes', () => {
    const log = dayLog(diet(), '2026-11-03', { b: 'done', l: 'done' })
    expect(log.completed).toBe(false)
    expect(recountCheckinLog(diet({ requiredCheckins: 2 }), log).completed).toBe(true)
  })
})

describe('metrics treat check-in habits like any habit', () => {
  const habit = diet({ requiredCheckins: 2 })
  const logs = [
    dayLog(habit, '2026-11-01', { b: 'done', l: 'done', d: 'missed' }),
    dayLog(habit, '2026-11-02', { b: 'done', l: 'missed', d: 'done' }),
    dayLog(habit, '2026-11-03', { b: 'done' }),
  ]

  it('keeps the streak through a partly done today', () => {
    expect(currentStreak(habit, logs, '2026-11-03')).toBe(2)
  })

  it('breaks the streak on a lost day', () => {
    const lost = [
      ...logs.slice(0, 1),
      dayLog(habit, '2026-11-02', { b: 'missed', l: 'missed' }),
      logs[2]!,
    ]
    expect(currentStreak(habit, lost, '2026-11-03')).toBe(0)
    expect(longestStreak(habit, lost, '2026-11-03')).toBe(1)
  })

  it('steps over an excused day', () => {
    const rested = [
      logs[0]!,
      { ...dayLog(habit, '2026-11-02', { b: 'missed' }), excused: 'sick' as const },
      logs[2]!,
    ]
    expect(currentStreak(habit, rested, '2026-11-03')).toBe(1)
    const done3 = dayLog(habit, '2026-11-03', { b: 'done', l: 'done' })
    expect(currentStreak(habit, [rested[0]!, rested[1]!, done3], '2026-11-03')).toBe(2)
    expect(
      completionRateInRange(habit, [rested[0]!, rested[1]!, done3], '2026-11-01', '2026-11-03'),
    ).toBe(1)
  })

  it('fills the ring by done against required, and completes on value', () => {
    expect(todayProgress(habit, logs[2])).toBe(0.5)
    expect(todayProgress(habit, logs[0])).toBe(1)
    expect(isLogComplete(habit, 2)).toBe(true)
    expect(isLogComplete(habit, 1)).toBe(false)
  })

  it("adds check-in progress to today's status row", () => {
    const [row] = todayStatusFromRows([habit], logs, '2026-11-03')
    expect(row!.checkins).toMatchObject({ done: 1, total: 3, required: 2 })
    expect(row!.completed).toBe(false)
  })
})

describe('other habit types are unchanged', () => {
  const base = {
    id: 'h',
    name: 'H',
    frequency: { type: 'daily' as const },
    sortOrder: 0,
    createdAt: '2026-10-01T00:00:00.000Z',
  }

  it('boolean, quantity and timer complete as before', () => {
    expect(isLogComplete({ ...base, type: 'boolean' }, undefined, true)).toBe(true)
    expect(isLogComplete({ ...base, type: 'quantity', targetValue: 8 }, 8)).toBe(true)
    expect(isLogComplete({ ...base, type: 'quantity', targetValue: 8 }, 7)).toBe(false)
    expect(isLogComplete({ ...base, type: 'timer', targetValue: 30 }, 30)).toBe(true)
    expect(
      todayProgress(
        { ...base, type: 'quantity', targetValue: 8 },
        { habitId: 'h', date: 'd', completed: false, value: 4, loggedAt: '' },
      ),
    ).toBe(0.5)
  })

  it('status rows carry no check-in progress', () => {
    const [row] = todayStatusFromRows([{ ...base, type: 'boolean' }], [], '2026-11-03')
    expect(row!.checkins).toBeUndefined()
  })
})
