/**
 * Habit metric tests — streaks, rates, and mid-week start dates.
 */

import { describe, expect, it } from 'vitest'
import {
  completionRate,
  completionRateInRange,
  currentStreak,
  habitStrength,
  isDueOnDate,
  longestStreak,
  todayProgress,
  indexLogsByDate,
} from './habitMetrics'
import type { Habit, HabitLog } from './types'

function habit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: '1',
    name: 'Run',
    type: 'boolean',
    frequency: { type: 'daily' },
    sortOrder: 0,
    createdAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
  }
}

function log(date: string, completed = true): HabitLog {
  return { habitId: '1', date, completed, loggedAt: `${date}T08:00:00.000Z` }
}

describe('isDueOnDate', () => {
  it('does not schedule days before the habit existed', () => {
    const row = habit({ createdAt: '2026-08-05T12:00:00.000Z' })
    expect(isDueOnDate(row, '2026-08-04', new Map())).toBe(false)
    expect(isDueOnDate(row, '2026-08-05', new Map())).toBe(true)
  })

  it('respects specific weekdays (0 = Sunday)', () => {
    const row = habit({ frequency: { type: 'specific_days', days: [1, 3, 5] } })
    // 2026-08-03 is Monday
    expect(isDueOnDate(row, '2026-08-03', new Map())).toBe(true)
    expect(isDueOnDate(row, '2026-08-04', new Map())).toBe(false)
  })

  it('stops counting times_per_week once the quota is already met', () => {
    const row = habit({ frequency: { type: 'times_per_week', count: 2 } })
    const logs = indexLogsByDate([log('2026-08-02'), log('2026-08-03')])
    // week of Aug 2 2026 starts Sunday Aug 2
    expect(isDueOnDate(row, '2026-08-04', logs)).toBe(false)
    expect(isDueOnDate(row, '2026-08-02', indexLogsByDate([]))).toBe(true)
  })
})

describe('currentStreak', () => {
  it('counts consecutive due days and ignores an open today', () => {
    const row = habit()
    const logs = [log('2026-08-04'), log('2026-08-05')]
    expect(currentStreak(row, logs, '2026-08-06')).toBe(2)
  })

  it('breaks on a due day marked missed', () => {
    const row = habit()
    const logs = [log('2026-08-03'), log('2026-08-04', false), log('2026-08-05')]
    expect(currentStreak(row, logs, '2026-08-05')).toBe(1)
  })

  it('holds over an unlogged day still in grace, without counting it', () => {
    const row = habit()
    const logs = [log('2026-08-03'), log('2026-08-05')]
    // 08-04 is within 4 days of 08-05 and not logged: on hold.
    expect(currentStreak(row, logs, '2026-08-05')).toBe(2)
    // Logging it late adds it.
    expect(currentStreak(row, [...logs, log('2026-08-04')], '2026-08-05')).toBe(3)
  })

  it('holds over several unlogged days in grace, and breaks once they leave it', () => {
    const row = habit()
    const logs = [log('2026-08-01'), log('2026-08-02')]
    // 08-03 to 08-05 unlogged, today 08-06 still open: all within grace.
    expect(currentStreak(row, logs, '2026-08-06')).toBe(2)
    // On 08-08 the window starts at 08-04: 08-03 is now missed for good.
    expect(currentStreak(row, logs, '2026-08-08')).toBe(0)
  })

  it('skips non-scheduled weekdays without breaking', () => {
    const row = habit({ frequency: { type: 'specific_days', days: [1, 3] } })
    const logs = [log('2026-08-03'), log('2026-08-05')]
    expect(currentStreak(row, logs, '2026-08-05')).toBe(2)
  })
})

describe('longestStreak', () => {
  it('returns the best historical run', () => {
    const row = habit()
    const logs = [
      log('2026-08-01'),
      log('2026-08-02'),
      log('2026-08-04'),
      log('2026-08-05'),
      log('2026-08-06'),
    ]
    // 08-03 is long past its grace window: missed.
    expect(longestStreak(row, logs, '2026-08-20')).toBe(3)
  })

  it('does not let a day on hold split the best run', () => {
    const row = habit()
    const logs = [
      log('2026-08-01'),
      log('2026-08-02'),
      log('2026-08-04'),
      log('2026-08-05'),
      log('2026-08-06'),
    ]
    expect(longestStreak(row, logs, '2026-08-06')).toBe(5)
  })
})

describe('completionRate', () => {
  it('is completed / scheduled for daily habits', () => {
    const row = habit({ createdAt: '2026-08-01T00:00:00.000Z' })
    const logs = [log('2026-08-01'), log('2026-08-02')]
    expect(completionRateInRange(row, logs, '2026-08-01', '2026-08-04')).toBeCloseTo(0.5)
  })

  it('returns 0 when the window is empty', () => {
    const row = habit({ createdAt: '2026-08-10T00:00:00.000Z' })
    expect(completionRate(row, [], 'week', '2026-08-01')).toBe(0)
  })
})

describe('habitStrength', () => {
  it('is a 0–100 composite', () => {
    const row = habit()
    const logs = Array.from({ length: 10 }, (_, i) =>
      log(`2026-08-${String(i + 1).padStart(2, '0')}`),
    )
    const score = habitStrength(row, logs, '2026-08-10')
    expect(score).toBeGreaterThan(0)
    expect(score).toBeLessThanOrEqual(100)
  })
})

describe('todayProgress', () => {
  it('fills quantity toward the target', () => {
    const row = habit({ type: 'quantity', targetValue: 8 })
    expect(todayProgress(row, log('2026-08-01', true))).toBe(0)
    expect(todayProgress(row, { ...log('2026-08-01'), value: 4, completed: false })).toBe(0.5)
    expect(todayProgress(row, { ...log('2026-08-01'), value: 8, completed: true })).toBe(1)
  })
})

describe('excused days (rest, sick, travel)', () => {
  const excused = (date: string): HabitLog => ({ ...log(date, false), excused: 'sick' })

  it('are not due', () => {
    expect(isDueOnDate(habit(), '2026-08-10', indexLogsByDate([excused('2026-08-10')]))).toBe(false)
  })

  it('neither break a streak nor add to it', () => {
    const logs = [
      log('2026-08-08'),
      log('2026-08-09'),
      excused('2026-08-10'),
      excused('2026-08-11'),
      log('2026-08-12'),
    ]
    expect(currentStreak(habit(), logs, '2026-08-12')).toBe(3)
    expect(longestStreak(habit(), logs, '2026-08-12')).toBe(3)
  })

  it('leave the completion rate', () => {
    const logs = [log('2026-08-10'), excused('2026-08-11')]
    expect(completionRateInRange(habit(), logs, '2026-08-10', '2026-08-11')).toBe(1)
  })
})

describe('a day marked missed resets the streak at once', () => {
  const timer = () => habit({ type: 'timer', targetValue: 90, unit: 'Minutes' })
  const done = (date: string): HabitLog => ({
    habitId: '1',
    date,
    completed: true,
    value: 90,
    loggedAt: `${date}T08:00:00.000Z`,
  })

  it('a timer habit marked missed yesterday has a streak of 0 today, not one held over', () => {
    const logs: HabitLog[] = [
      done('2026-12-03'),
      done('2026-12-04'),
      done('2026-12-05'),
      { habitId: '1', date: '2026-12-06', completed: false, missed: true, value: 20, loggedAt: '' },
    ]
    expect(currentStreak(timer(), logs, '2026-12-07')).toBe(0)
  })

  it('a miss two days back still ends the streak, and later done days start a new one', () => {
    const logs: HabitLog[] = [
      done('2026-12-03'),
      { habitId: '1', date: '2026-12-04', completed: false, missed: true, loggedAt: '' },
      done('2026-12-05'),
      done('2026-12-06'),
    ]
    expect(currentStreak(timer(), logs, '2026-12-07')).toBe(2)
    expect(longestStreak(timer(), logs, '2026-12-07')).toBe(2)
  })

  it('a rest day keeps the streak going', () => {
    const logs: HabitLog[] = [
      done('2026-12-04'),
      { habitId: '1', date: '2026-12-05', completed: false, excused: 'rest', loggedAt: '' },
      done('2026-12-06'),
    ]
    expect(currentStreak(timer(), logs, '2026-12-07')).toBe(2)
  })

  it('a day nobody logged or marked, still in grace, stays on hold (it can still be logged)', () => {
    const logs: HabitLog[] = [done('2026-12-04'), done('2026-12-05')]
    expect(currentStreak(timer(), logs, '2026-12-07')).toBe(2)
  })

  it('an amount short of target that nobody marked missed stays on hold in grace', () => {
    const logs: HabitLog[] = [
      done('2026-12-04'),
      done('2026-12-05'),
      { habitId: '1', date: '2026-12-06', completed: false, value: 30, loggedAt: '' },
    ]
    expect(currentStreak(timer(), logs, '2026-12-07')).toBe(2)
  })

  it('a yes/no habit marked missed yesterday is 0 too', () => {
    const logs: HabitLog[] = [
      log('2026-12-05'),
      { habitId: '1', date: '2026-12-06', completed: false, missed: true, loggedAt: '' },
    ]
    expect(currentStreak(habit(), logs, '2026-12-07')).toBe(0)
  })
})
