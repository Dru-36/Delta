import { describe, expect, it } from 'vitest'
import type { Habit, HabitLog } from '../features/habits/types'
import {
  isDayPlanned,
  blockProblem,
  planHabits,
  visibleBlocks,
  DEFAULT_DAY_WINDOW,
  findConflict,
  formatDuration,
  isPlanLocked,
  overlaps,
  plannedSummary,
  roomAt,
  snap,
  sortBlocks,
  toHHMM,
  toMinutes,
  type DayBlock,
} from './dayPlan'

const block = (id: string, start: string, minutes: number, title = id): DayBlock => ({
  id,
  date: '2026-10-14',
  start,
  minutes,
  title,
})

describe('times', () => {
  it('converts between HH:mm and minutes', () => {
    expect(toMinutes('07:30')).toBe(450)
    expect(toHHMM(450)).toBe('07:30')
    expect(toHHMM(1440)).toBe('24:00')
  })

  it('snaps to 15 minutes', () => {
    expect(snap(452)).toBe(450)
    expect(snap(458)).toBe(465)
  })
})

describe('overlaps', () => {
  it('lets blocks touch end to start', () => {
    expect(overlaps(block('a', '09:00', 60), block('b', '10:00', 30))).toBe(false)
  })

  it('catches any shared minute', () => {
    expect(overlaps(block('a', '09:00', 60), block('b', '09:45', 30))).toBe(true)
    expect(overlaps(block('a', '09:00', 120), block('b', '09:30', 15))).toBe(true)
  })

  it('ignores the block itself when it is moved', () => {
    const a = block('a', '09:00', 60)
    expect(findConflict({ ...a, start: '09:30' }, [a])).toBeUndefined()
  })
})

describe('blockProblem', () => {
  const others = [block('gym', '07:00', 60, 'Gym')]

  it('accepts a clean block', () => {
    expect(blockProblem(block('x', '08:00', 60), others, DEFAULT_DAY_WINDOW)).toBeNull()
  })

  it('rejects an overlap and names the other block', () => {
    expect(blockProblem(block('x', '07:30', 60), others, DEFAULT_DAY_WINDOW)).toMatch(/Gym/)
  })

  it('rejects leaving the day window', () => {
    expect(blockProblem(block('x', '05:45', 30), [], DEFAULT_DAY_WINDOW)).toMatch(/between/)
    expect(blockProblem(block('x', '22:30', 60), [], DEFAULT_DAY_WINDOW)).toMatch(/between/)
  })

  it('rejects off-step times, short blocks and blank titles', () => {
    expect(blockProblem(block('x', '08:10', 60), [], DEFAULT_DAY_WINDOW)).toMatch(/15-minute/)
    expect(blockProblem(block('x', '08:00', 0), [], DEFAULT_DAY_WINDOW)).toMatch(/15-minute|least/)
    expect(blockProblem(block('x', '08:00', 60, ' '), [], DEFAULT_DAY_WINDOW)).toMatch(/Name/)
  })
})

describe('roomAt', () => {
  const others = [block('a', '09:00', 60), block('b', '10:30', 30)]

  it('gives the default hour when the slot is clear', () => {
    expect(roomAt(toMinutes('07:00'), others, DEFAULT_DAY_WINDOW)).toBe(60)
  })

  it('stops at the next block', () => {
    expect(roomAt(toMinutes('10:00'), others, DEFAULT_DAY_WINDOW)).toBe(30)
  })

  it('stops at the end of the day', () => {
    expect(roomAt(toMinutes('22:30'), others, DEFAULT_DAY_WINDOW)).toBe(30)
  })

  it('is zero inside a block or before the window', () => {
    expect(roomAt(toMinutes('09:15'), others, DEFAULT_DAY_WINDOW)).toBe(0)
    expect(roomAt(toMinutes('05:00'), others, DEFAULT_DAY_WINDOW)).toBe(0)
  })
})

describe('plan summary', () => {
  it('sorts by start time', () => {
    expect(
      sortBlocks([block('b', '10:00', 15), block('a', '08:00', 15)]).map((row) => row.id),
    ).toEqual(['a', 'b'])
  })

  it('totals planned hours against the window', () => {
    expect(
      plannedSummary([block('a', '08:00', 600), block('b', '19:00', 60)], DEFAULT_DAY_WINDOW),
    ).toBe('11 h planned of 17 h')
    expect(plannedSummary([block('a', '08:00', 90)], DEFAULT_DAY_WINDOW)).toBe(
      '1.5 h planned of 17 h',
    )
  })

  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45 min')
    expect(formatDuration(60)).toBe('1 h')
    expect(formatDuration(90)).toBe('1 h 30 min')
  })

  it('locks a plan once its date arrives', () => {
    expect(isPlanLocked('2026-10-14', '2026-10-13')).toBe(false)
    expect(isPlanLocked('2026-10-13', '2026-10-13')).toBe(true)
    expect(isPlanLocked('2026-10-12', '2026-10-13', false)).toBe(true)
  })

  it('keeps an unstarted today open for the morning brief', () => {
    expect(isPlanLocked('2026-10-13', '2026-10-13', false)).toBe(false)
  })
})

describe('planHabits', () => {
  const habit = (id: string, frequency: Habit['frequency'], extra: Partial<Habit> = {}): Habit => ({
    id,
    name: id,
    type: 'boolean',
    frequency,
    sortOrder: 0,
    createdAt: '2026-09-01T08:00:00.000Z',
    ...extra,
  })
  const log = (habitId: string, date: string, extra: Partial<HabitLog> = {}): HabitLog => ({
    habitId,
    date,
    completed: true,
    loggedAt: `${date}T09:00:00.000Z`,
    ...extra,
  })
  // 2026-10-15 is a Thursday (weekday 4).
  const date = '2026-10-15'
  const daily = habit('read', { type: 'daily' })
  const mondays = habit('swim', { type: 'specific_days', days: [1] })
  const gym = habit('gym', { type: 'times_per_week', count: 3 })

  it('counts every due daily habit, placed or not, and skips habits not due', () => {
    const rows = planHabits([daily, mondays], [], date, [])
    expect(rows.map((row) => [row.habit.id, row.counts])).toEqual([['read', true]])
  })

  it('offers an unplaced quota habit without counting it', () => {
    const [row] = planHabits([gym], [], date, [])
    expect(row).toMatchObject({ quota: true, counts: false })
  })

  it('counts a quota habit placed on the day, even once the quota is met', () => {
    const done = ['2026-10-11', '2026-10-12', '2026-10-13'].map((day) => log('gym', day))
    expect(planHabits([gym], done, date, [])).toEqual([])
    const placed = planHabits(
      [gym],
      done,
      date,
      [block('b', '18:00', 60, 'Gym')].map((row) => ({ ...row, habitId: 'gym' })),
    )
    expect(placed[0]).toMatchObject({ counts: true })
  })

  it('never counts a habit set aside that day', () => {
    const [row] = planHabits(
      [daily],
      [log('read', date, { completed: false, excused: 'sick' })],
      date,
      [],
    )
    expect(row).toMatchObject({ excused: true, counts: false })
  })

  it('drops archived habits and hides their blocks', () => {
    const archived = habit('old', { type: 'daily' }, { archivedAt: '2026-10-14T10:00:00.000Z' })
    const blocks = [{ ...block('b', '07:00', 30, 'Old'), habitId: 'old' }, block('c', '09:00', 30)]
    const rows = planHabits([archived], [], date, blocks)
    expect(rows).toEqual([])
    expect(visibleBlocks(blocks, rows).map((row) => row.id)).toEqual(['c'])
  })

  it("reports done from the habit's log", () => {
    expect(planHabits([daily], [log('read', date)], date, [])[0]!.done).toBe(true)
  })
})

describe('isDayPlanned', () => {
  it('is planned once the plan step was saved', () => {
    expect(isDayPlanned('2026-12-07T20:00:00Z', [])).toBe(true)
  })
  it('is planned with two or more different habits on the timeline', () => {
    expect(isDayPlanned(undefined, [{ habitId: 'a' }, { habitId: 'b' }])).toBe(true)
    expect(isDayPlanned(null, [{ habitId: 'a' }, { habitId: 'b' }, {}])).toBe(true)
  })
  it('is not planned with one habit, even placed several times, or with placeholders only', () => {
    expect(isDayPlanned(undefined, [{ habitId: 'a' }, { habitId: 'a' }])).toBe(false)
    expect(isDayPlanned(undefined, [{ habitId: 'a' }, {}, {}])).toBe(false)
    expect(isDayPlanned(undefined, [])).toBe(false)
  })
})
