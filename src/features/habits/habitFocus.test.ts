import { describe, expect, it } from 'vitest'
import { addDays, currentStreak, longestStreak } from '../../life/features/habits/habitMetrics'
import type { Habit, HabitLog } from '../../life/features/habits/types'
import {
  activeCard,
  habitStats,
  heatmap,
  medals,
  milestoneView,
  mondayOf,
  runBars,
  streakFigure,
  streakFooter,
  streakRuns,
} from './habitFocus'

// Sunday 20 Dec 2026.
const TODAY = '2026-12-20'

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Read',
  type: 'boolean',
  frequency: { type: 'daily' },
  sortOrder: 1,
  createdAt: '2026-11-01T08:00:00.000Z',
  ...over,
})

const log = (date: string, over: Partial<HabitLog> = {}): HabitLog => ({
  habitId: 'h1',
  date,
  completed: true,
  loggedAt: `${date}T09:00:00`,
  ...over,
})

/** Logs from a pattern ending at `end`: 1 done, 0 logged not done (a closed miss), . nothing. */
const pattern = (p: string, end = TODAY): HabitLog[] =>
  [...p].flatMap((c, i) => {
    const date = addDays(end, i - (p.length - 1))
    if (c === '1') return [log(date)]
    if (c === '0') return [log(date, { completed: false, missed: true })]
    return []
  })

describe('streakRuns', () => {
  it('splits done days into runs at each miss, oldest first', () => {
    const logs = pattern('1110110111')
    const h = habit({ createdAt: `${addDays(TODAY, -9)}T08:00:00.000Z` })
    expect(streakRuns(h, logs, TODAY)).toEqual([3, 2, 3])
  })

  it('agrees with currentStreak and longestStreak', () => {
    const h = habit({ createdAt: `${addDays(TODAY, -29)}T08:00:00.000Z` })
    const logs = pattern('111111101111111111110111001111')
    const runs = streakRuns(h, logs, TODAY)
    expect(runs.at(-1)).toBe(currentStreak(h, logs, TODAY))
    expect(Math.max(...runs)).toBe(longestStreak(h, logs, TODAY))
  })

  it('leaves today open: not done today neither counts nor breaks', () => {
    const h = habit({ createdAt: `${addDays(TODAY, -2)}T08:00:00.000Z` })
    const logs = pattern('11.')
    expect(streakRuns(h, logs, TODAY)).toEqual([2])
    expect(currentStreak(h, logs, TODAY)).toBe(2)
  })

  it('steps over unlogged days still in grace, and over set-aside days', () => {
    const h = habit({ createdAt: `${addDays(TODAY, -5)}T08:00:00.000Z` })
    const logs = [
      ...pattern('111', addDays(TODAY, -3)),
      log(addDays(TODAY, -2), { completed: false, excused: 'rest' }),
      // Yesterday is unlogged and in grace: on hold.
      log(TODAY),
    ]
    expect(streakRuns(h, logs, TODAY)).toEqual([4])
  })

  it('skips days a specific-days habit is not due', () => {
    // Mondays, Wednesdays and Fridays only; done on each of them for two weeks.
    const h = habit({
      frequency: { type: 'specific_days', days: [1, 3, 5] },
      createdAt: '2026-12-07T08:00:00.000Z',
    })
    const due = ['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14', '2026-12-16', '2026-12-18']
    expect(
      streakRuns(
        h,
        due.map((d) => log(d)),
        TODAY,
      ),
    ).toEqual([6])
  })

  it('counts nothing before the habit existed and ignores other habits', () => {
    const h = habit({ createdAt: `${TODAY}T08:00:00.000Z` })
    const logs = [log(addDays(TODAY, -3)), log(TODAY, { habitId: 'other' })]
    expect(streakRuns(h, logs, TODAY)).toEqual([])
  })
})

describe('habitStats', () => {
  it('reads streak, best, the last 30 days and a personal best', () => {
    const h = habit({ createdAt: `${addDays(TODAY, -39)}T08:00:00.000Z` })
    // 40 days: a 10-day run, a miss, 20 done with one miss inside, today done.
    const logs = pattern('1111111111' + '0' + '11111111110' + '111111111111111111')
    const s = habitStats(h, logs, TODAY)
    expect(s.streak).toBe(18)
    expect(s.best).toBe(18)
    expect(s.isBest).toBe(true)
    expect(s.runs).toEqual([10, 10, 18])
    // The last 30 days start at the first miss, so both misses fall inside them.
    expect(s.last30).toBe(28)
    expect(s.ring).toBeCloseTo(28 / 30)
  })

  it('is no personal best at 0, even with no best', () => {
    const s = habitStats(habit({ createdAt: `${TODAY}T08:00:00.000Z` }), [], TODAY)
    expect(s).toMatchObject({ streak: 0, best: 0, isBest: false, last30: 0, ring: 0, runs: [] })
  })

  it('is a personal best when the streak ties the best', () => {
    const h = habit({ createdAt: `${addDays(TODAY, -6)}T08:00:00.000Z` })
    const s = habitStats(h, pattern('1110111'), TODAY)
    expect(s.streak).toBe(3)
    expect(s.best).toBe(3)
    expect(s.isBest).toBe(true)
  })
})

describe('runBars', () => {
  it('keeps the last 14, scales to the tallest and marks the current and the best', () => {
    const runs = [50, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 20, 12, 13, 6]
    const bars = runBars(runs, 6)
    expect(bars).toHaveLength(14)
    expect(bars[0]!.length).toBe(2)
    // The best ever (50) has scrolled off, so none of the shown bars is marked best.
    expect(bars.some((b) => b.best)).toBe(false)
    expect(bars.find((b) => b.length === 20)!.pct).toBe(100)
    expect(bars.at(-1)).toMatchObject({ length: 6, current: true, pct: 30 })
  })

  it('has no current bar when the streak is 0, and marks the latest of equal bests', () => {
    const bars = runBars([4, 9, 2, 9], 0)
    expect(bars.some((b) => b.current)).toBe(false)
    expect(bars.map((b) => b.best)).toEqual([false, false, false, true])
  })

  it('is empty with no runs', () => {
    expect(runBars([], 0)).toEqual([])
  })
})

describe('heatmap', () => {
  it('is 16 Monday-first weeks ending with this week, future days blank', () => {
    const h = habit({ createdAt: '2026-01-01T08:00:00.000Z' })
    const map = heatmap(h, [], TODAY)
    expect(map.weeks).toHaveLength(16)
    expect(map.weeks.every((w) => w.length === 7)).toBe(true)
    expect(map.weeks[0]![0]!.date).toBe(addDays(mondayOf(TODAY), -105))
    // 20 Dec 2026 is a Sunday: the last cell of the last week, and it is today.
    const last = map.weeks[15]![6]!
    expect(last).toMatchObject({ date: TODAY, today: true, state: 'open' })
    expect(map.weeks.flat().filter((c) => c.today)).toHaveLength(1)
  })

  it('marks future days in this week', () => {
    const map = heatmap(habit({ createdAt: '2026-01-01T08:00:00.000Z' }), [], '2026-12-16')
    expect(map.weeks[15]!.map((c) => c.state)).toEqual([
      'open',
      'open',
      'open',
      'future',
      'future',
      'future',
      'future',
    ])
  })

  it('tells done, missed, not due, set aside and before the habit apart', () => {
    const h = habit({
      frequency: { type: 'specific_days', days: [1, 3, 5] },
      createdAt: '2026-12-02T08:00:00.000Z',
    })
    const logs = [
      log('2026-12-04'),
      log('2026-12-09', { completed: false, excused: 'sick' }),
      log('2026-12-11'),
    ]
    const map = heatmap(h, logs, TODAY)
    const at = (date: string) => map.weeks.flat().find((c) => c.date === date)!.state
    expect(at('2026-11-30')).toBe('off') // a Monday before the habit
    expect(at('2026-12-02')).toBe('missed') // due, not done, past grace
    expect(at('2026-12-03')).toBe('off') // a Thursday: not due
    expect(at('2026-12-04')).toBe('done')
    expect(at('2026-12-09')).toBe('paused')
    expect(at('2026-12-11')).toBe('done')
    expect(at('2026-12-18')).toBe('open') // in grace, unlogged
    expect(at('2026-12-20')).toBe('off') // today, a Sunday
    // Decided due days: 02, 04, 07, 11, 14 (missed 02, 07, 14 · done 04, 11); 16 and 18 still open.
    expect(map.pct).toBe(40)
  })

  it('labels the column that holds a month’s 1st', () => {
    const map = heatmap(habit(), [], TODAY)
    const labelled = map.months.map((m, i) => (m ? `${i}:${m}` : null)).filter(Boolean)
    // Columns start Mon 31 Aug: Sep 1 in column 0, Oct 1 in 4, Nov 1 in 8 (Sun), Dec 1 in 13.
    expect(labelled).toEqual(['0:Sep', '4:Oct', '8:Nov', '13:Dec'])
  })

  it('has no percentage with nothing decided', () => {
    expect(heatmap(habit({ createdAt: `${TODAY}T08:00:00.000Z` }), [], TODAY).pct).toBeNull()
  })
})

describe('milestoneView', () => {
  it('fills up to the streak and outlines the next', () => {
    const m = milestoneView(12, 14)
    expect(m.next).toBe(21)
    expect(m.marks.map((x) => [x.at, x.reached, x.next])).toEqual([
      [7, true, false],
      [21, false, true],
      [30, false, false],
      [66, false, false],
      [100, false, false],
    ])
    expect(m.fill).toBeCloseTo((0 + 5 / 14) / 4)
    expect(m.line).toBe('9 more days to reach 21.')
  })

  it('says one day, and starts empty below the first', () => {
    const m = milestoneView(6, 6)
    expect(m.fill).toBe(0)
    expect(m.line).toBe('1 more day to reach 7.')
  })

  it('at a milestone the next one is ahead', () => {
    const m = milestoneView(30, 30)
    expect(m.next).toBe(66)
    expect(m.marks.filter((x) => x.reached).map((x) => x.at)).toEqual([7, 21, 30])
    expect(m.fill).toBeCloseTo(2 / 4)
  })

  it('at 0 asks for today’s tick and names the best', () => {
    expect(milestoneView(0, 14).line).toBe('Tick it today to start a new run. Your best is 14.')
  })

  it('past 100 the track is full', () => {
    const m = milestoneView(120, 120)
    expect(m.next).toBeNull()
    expect(m.fill).toBe(1)
    expect(m.line).toBe('Every milestone reached. Your best is 120.')
  })
})

describe('words', () => {
  it('writes the footer and the figure', () => {
    expect(streakFooter('day streak', 6, true)).toBe('day streak · personal best')
    expect(streakFooter('not out', 0, false)).toBe('not out · a new run starts today')
    expect(streakFooter('straight wins', 4, false)).toBe('straight wins')
    expect(streakFigure(6, '*')).toBe('6*')
    expect(streakFigure(0, '*')).toBe('0')
    expect(streakFigure(6, '')).toBe('6')
  })

  it('finds the card in view', () => {
    expect(activeCard(0, 300, 12, 5)).toBe(0)
    expect(activeCard(320, 300, 12, 5)).toBe(1)
    expect(activeCard(5000, 300, 12, 5)).toBe(4)
    expect(activeCard(10, 0, 12, 5)).toBe(0)
    expect(activeCard(10, 300, 12, 0)).toBe(0)
  })
})

describe('medals', () => {
  it('the best streak earns, the current one counts down', () => {
    expect(medals(5, 23)).toEqual([
      { at: 7, earned: true, toGo: 0 },
      { at: 21, earned: true, toGo: 0 },
      { at: 30, earned: false, toGo: 25 },
      { at: 66, earned: false, toGo: 61 },
      { at: 100, earned: false, toGo: 95 },
    ])
  })
  it('is earned on the day itself', () => {
    expect(medals(7, 7)[0]).toEqual({ at: 7, earned: true, toGo: 0 })
    expect(medals(6, 6)[0]).toEqual({ at: 7, earned: false, toGo: 1 })
    expect(medals(100, 100).every((m) => m.earned)).toBe(true)
  })
})
