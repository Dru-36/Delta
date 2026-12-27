import { describe, expect, it } from 'vitest'
import { planHabits, type DayBlock } from '../../life/data/dayPlan'
import type { Habit } from '../../life/features/habits/types'
import { nowNext } from '../../life/features/home/todayAgenda'
import {
  blockBox,
  blockKind,
  canStep,
  commitableHabits,
  dateLabel,
  defaultSlot,
  draftProblem,
  formatRange,
  hourMarks,
  lengthOptions,
  momentRows,
  nowOffset,
  placeableHabits,
  startOptions,
  timelineHeight,
} from './planLayout'

const WINDOW = { startHour: 6, endHour: 23 }
const D = '2026-11-04'
const block = (start: string, minutes = 60, over: Partial<DayBlock> = {}): DayBlock => ({
  id: `b-${start}`,
  date: D,
  start,
  minutes,
  title: 'Deep work',
  ...over,
})
const habit = (id: string, name: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name,
  type: 'boolean',
  frequency: { type: 'daily' },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

describe('timeline geometry', () => {
  it('places a block by its start and length', () => {
    expect(blockBox(block('06:00', 15), WINDOW)).toEqual({ top: 0, height: 30 })
    expect(blockBox(block('09:30', 60), WINDOW)).toEqual({ top: 420, height: 120 })
    expect(timelineHeight(WINDOW)).toBe(17 * 120)
  })

  it('lists an hour line per hour of the window, and 15-minute starts', () => {
    expect(hourMarks(WINDOW)).toHaveLength(17)
    expect(hourMarks(WINDOW)[0]).toBe(6)
    const starts = startOptions(WINDOW)
    expect(starts[0]).toBe('06:00')
    expect(starts.at(-1)).toBe('22:45')
    expect(starts).toHaveLength(17 * 4)
  })

  it('puts now on the timeline only inside the window', () => {
    expect(nowOffset(5 * 60, WINDOW)).toBeNull()
    expect(nowOffset(23 * 60, WINDOW)).toBeNull()
    expect(nowOffset(7 * 60 + 30, WINDOW)).toBe(180)
  })

  it('formats a range and keeps a block length that is not on the list', () => {
    expect(formatRange(block('09:00', 90))).toBe('09:00–10:30')
    expect(lengthOptions(60)).toContain(60)
    expect(lengthOptions(75)).toContain(75)
    expect(lengthOptions(75)).toEqual([...lengthOptions(75)].sort((a, b) => a - b))
  })
})

describe('defaultSlot', () => {
  it('starts at the window start on an empty day, an hour long', () => {
    expect(defaultSlot([], WINDOW)).toEqual({ start: '06:00', minutes: 60 })
  })

  it('starts at the next quarter hour after now', () => {
    expect(defaultSlot([], WINDOW, 10 * 60 + 5)).toEqual({ start: '10:15', minutes: 60 })
  })

  it('skips a taken slot and shortens to the room before the next block', () => {
    const others = [block('06:00', 60), block('07:30', 60)]
    expect(defaultSlot(others, WINDOW)).toEqual({ start: '07:00', minutes: 30 })
  })

  it('is null when the day is full from there', () => {
    expect(defaultSlot([block('06:00', 17 * 60)], WINDOW)).toBeNull()
    expect(defaultSlot([], WINDOW, 23 * 60)).toBeNull()
  })
})

describe('habits to place', () => {
  const read = habit('h1', 'Read')
  const diet = habit('h2', 'Diet', {
    type: 'checkins',
    checkins: [{ id: 'c1', label: 'Lunch', time: '13:00' }],
    requiredCheckins: 1,
  })
  const quotaDiet = habit('h3', 'Quota diet', {
    type: 'checkins',
    frequency: { type: 'times_per_week', count: 3 },
    checkins: [{ id: 'c1', label: 'Lunch', time: '13:00' }],
    requiredCheckins: 1,
  })

  it('offers unplaced plain habits, and quota check-in habits as a whole', () => {
    const onPlan = planHabits([read, diet, quotaDiet], [], D, [])
    expect(placeableHabits(onPlan).map((r) => r.habit.name)).toEqual(['Read'])
    expect(commitableHabits(onPlan).map((r) => r.habit.name)).toEqual(['Quota diet'])
  })

  it('stops offering a habit once it has a block', () => {
    const placed = block('07:00', 30, { habitId: 'h1', title: 'Read' })
    expect(placeableHabits(planHabits([read], [], D, [placed]))).toEqual([])
  })
})

describe('draftProblem', () => {
  it('passes a clean draft and names the first problem otherwise', () => {
    const base = { date: D }
    const ok = { title: 'Plan', start: '09:00', minutes: 30 }
    expect(draftProblem(ok, base, [], WINDOW)).toBeNull()
    expect(draftProblem({ ...ok, title: ' ' }, base, [], WINDOW)).toBe('Name the block.')
    expect(draftProblem(ok, base, [block('09:15', 60)], WINDOW)).toMatch('overlaps')
    // Editing a block does not conflict with itself.
    expect(draftProblem(ok, { ...base, id: 'b-09:15' }, [block('09:15', 60)], WINDOW)).toBeNull()
  })
})

describe('dates', () => {
  it('names today, tomorrow and yesterday, else the weekday', () => {
    expect(dateLabel('2026-11-03', '2026-11-03')).toBe('Today')
    expect(dateLabel('2026-11-04', '2026-11-03')).toBe('Tomorrow')
    expect(dateLabel('2026-11-02', '2026-11-03')).toBe('Yesterday')
    expect(dateLabel('2026-11-07', '2026-11-03')).toMatch(/Sat/)
  })

  it('steps back freely and forward 60 days', () => {
    expect(canStep('2026-01-01', '2026-11-03', -1)).toBe(true)
    expect(canStep('2027-01-01', '2026-11-03', 1)).toBe(true)
    expect(canStep('2027-01-02', '2026-11-03', 1)).toBe(false)
  })
})

describe('Today card rows', () => {
  const steps = habit('h9', 'steps')
  const onPlan = planHabits([steps], [], D, [])
  const work = block('17:30', 60)
  const walk = block('18:30', 30, { habitId: 'h9', title: 'steps' })

  it('says what is under way and what comes next, with what the next closes', () => {
    const rows = momentRows(nowNext([work, walk], 17 * 60 + 40), onPlan)
    expect(rows).toEqual([
      expect.objectContaining({
        tag: 'NOW',
        title: 'Deep work',
        line: 'until 18:30 · 50 min left',
        closes: false,
      }),
      { tag: 'NEXT', title: 'steps', line: 'Closes your steps habit', closes: true },
    ])
  })

  it('shows the plain start time for a placeholder, and no row for an empty gap', () => {
    expect(momentRows(nowNext([work], 9 * 60), onPlan)).toEqual([
      { tag: 'NEXT', title: 'Deep work', line: 'at 17:30', closes: false },
    ])
    expect(momentRows(nowNext([work], 19 * 60), onPlan)).toEqual([])
  })

  it('stops saying it closes a habit once that habit is done', () => {
    const done = planHabits(
      [steps],
      [{ habitId: 'h9', date: D, completed: true, loggedAt: D }],
      D,
      [],
    )
    expect(momentRows(nowNext([walk], 9 * 60), done)[0]?.line).toBe('at 18:30')
  })
})

describe('blockKind', () => {
  it('tells a placeholder, a habit and a check-in apart', () => {
    expect(blockKind({})).toBe('block')
    expect(blockKind({ habitId: 'h' })).toBe('habit')
    expect(blockKind({ habitId: 'h', checkinId: 'c' })).toBe('checkin')
  })
})
