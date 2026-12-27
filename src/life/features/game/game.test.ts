import { describe, expect, it } from 'vitest'
import type { DayRecord } from '../../data/dayRules'
import type { Habit, HabitLog, TodayHabitStatus } from '../habits/types'
import {
  comebackDates,
  computeBadges,
  earlyFinishDates,
  perfectWeeks,
  stepsWeeks,
  underBudgetWeeks,
  type BadgeInput,
} from './badges'
import {
  belts,
  careerWins,
  milestoneAt,
  nextMilestone,
  rankFor,
  recentLoss,
  season,
} from './career'
import {
  challengeHistory,
  lookback,
  pickChallenge,
  plannedDays,
  weeklyChallenge,
} from './challenge'
import { RANK_THRESHOLDS, RUN_MILESTONES } from './config'
import { addDays, mondayIndex, mondayOf, monthDates, weekDates } from './dates'
import { comebackStory, quoteOfDay, storyShelf, toLandText } from './inspire'
import { shouldShowWin, winMoment } from './moment'

type Day = Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>

const TODAY = '2026-12-18' // a Friday
const won = (date: string): Day => ({ date, verdict: 'won' })
const lost = (date: string): Day => ({ date, verdict: 'lost' })
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i))

function habit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: 'Read',
    type: 'boolean',
    frequency: { type: 'daily' },
    sortOrder: 0,
    createdAt: '2026-01-01T08:00:00.000Z',
    ...overrides,
  }
}

const log = (habitId: string, date: string, completed = true, loggedAt?: string): HabitLog => ({
  habitId,
  date,
  completed,
  loggedAt: loggedAt ?? `${date}T08:00:00`,
})

describe('dates', () => {
  it('finds Monday-to-Sunday weeks', () => {
    expect(mondayIndex(TODAY)).toBe(4)
    expect(mondayOf(TODAY)).toBe('2026-12-14')
    expect(mondayOf('2026-12-14')).toBe('2026-12-14')
    expect(mondayOf('2026-12-20')).toBe('2026-12-14')
    expect(weekDates('2026-12-14')).toEqual(range('2026-12-14', 7))
  })
  it('lists a month', () => {
    expect(monthDates(TODAY)).toHaveLength(31)
    expect(monthDates('2027-02-10')).toHaveLength(28)
    expect(monthDates(TODAY)[0]).toBe('2026-12-01')
  })
})

describe('career rank', () => {
  it('counts won days only', () => {
    expect(
      careerWins([won('2026-12-01'), lost('2026-12-02'), { date: '2026-12-03', paused: 'rest' }]),
    ).toBe(1)
  })
  it('climbs the ladder at each threshold and never past the top', () => {
    expect(rankFor(0)).toEqual({ index: 0, nextAt: 25, toNext: 25, progress: 0 })
    expect(rankFor(24).index).toBe(0)
    expect(rankFor(25).index).toBe(1)
    expect(rankFor(61)).toMatchObject({ index: 1, nextAt: 75, toNext: 14 })
    expect(rankFor(61).progress).toBeCloseTo(36 / 50)
    expect(rankFor(75).index).toBe(2)
    expect(rankFor(10_000)).toEqual({
      index: RANK_THRESHOLDS.length - 1,
      nextAt: null,
      toNext: 0,
      progress: 1,
    })
  })
})

describe('run milestones', () => {
  it('marks a run that lands on a milestone', () => {
    expect(RUN_MILESTONES).toEqual([3, 7, 14, 30, 50, 100])
    expect(milestoneAt(7)).toBe(7)
    expect(milestoneAt(8)).toBeNull()
    expect(nextMilestone(6)).toBe(7)
    expect(nextMilestone(7)).toBe(14)
    expect(nextMilestone(100)).toBeNull()
  })
  it('earns belts up to the best run', () => {
    expect(belts(14).map((b) => b.earned)).toEqual([true, true, true, false, false, false])
    expect(belts(0).every((b) => !b.earned)).toBe(true)
  })
})

describe('season', () => {
  it('reads the month as KO, loss on points, rest, open, today and future', () => {
    const days: Day[] = [
      won('2026-12-01'),
      lost('2026-12-02'),
      { date: '2026-12-03', paused: 'sick' },
      { date: '2026-12-04', unscored: true },
      { date: '2026-12-16' },
    ]
    const s = season(days, TODAY)
    expect(s.won).toBe(1)
    expect(s.lost).toBe(1)
    const cell = (d: string) => s.days.find((x) => x.date === d)?.cell
    expect(cell('2026-12-01')).toBe('won')
    expect(cell('2026-12-02')).toBe('lost')
    expect(cell('2026-12-03')).toBe('rest')
    expect(cell('2026-12-04')).toBe('rest')
    expect(cell('2026-12-05')).toBe('open')
    expect(cell('2026-12-16')).toBe('open')
    expect(cell(TODAY)).toBe('today')
    expect(cell('2026-12-19')).toBe('future')
  })
  it('shows today as won once it is', () => {
    expect(season([won(TODAY)], TODAY).days.find((d) => d.date === TODAY)?.cell).toBe('won')
  })
})

describe('recent loss (the comeback moment)', () => {
  it('finds a loss in grace, stepping over paused days', () => {
    expect(
      recentLoss([lost('2026-12-16'), { date: '2026-12-17', paused: 'rest' }], TODAY)?.date,
    ).toBe('2026-12-16')
  })
  it('ignores an old loss and a loss followed by a win', () => {
    expect(recentLoss([lost('2026-12-10')], TODAY)).toBeNull()
    expect(recentLoss([lost('2026-12-16'), won('2026-12-17')], TODAY)).toBeNull()
  })
})

describe('weekly challenge', () => {
  const protein = habit({
    id: 'p',
    name: 'Protein 145 g',
    type: 'quantity',
    targetValue: 145,
    unit: 'g',
  })
  const read = habit({ id: 'r', name: 'Read' })
  const monday = '2026-12-14'
  const window = lookback(monday)
  const windowDates = range(window.from, 28)
  // Read: every day of the lookback. Protein: 3 days in 7.
  const logs = [
    ...windowDates.map((d) => log('r', d)),
    ...windowDates.filter((_, i) => i % 7 < 3).map((d) => log('p', d)),
  ]

  it('reads 28 days that closed before Monday', () => {
    expect(window).toEqual({ from: '2026-11-12', to: '2026-12-09' })
  })
  it('counts planned days a week', () => {
    expect(plannedDays(habit())).toBe(7)
    expect(plannedDays(habit({ frequency: { type: 'specific_days', days: [1, 3, 5] } }))).toBe(3)
    expect(plannedDays(habit({ frequency: { type: 'times_per_week', count: 3 } }))).toBe(0)
  })
  it('picks the weakest habit and asks for one day more than usual', () => {
    const pick = pickChallenge([read, protein], logs, monday)
    expect(pick?.habit.id).toBe('p')
    expect(pick?.rate).toBeCloseTo(3 / 7)
    expect(pick?.target).toBe(4)
  })
  it('is the same whatever order the rows arrive in', () => {
    expect(pickChallenge([protein, read], [...logs].reverse(), monday)?.habit.id).toBe('p')
  })
  it('breaks ties by name, then id', () => {
    const a = habit({ id: 'z', name: 'Alpha' })
    const b = habit({ id: 'a', name: 'Beta' })
    expect(pickChallenge([b, a], [], monday)?.habit.id).toBe('z')
  })
  it('skips quota habits, habits on fewer than 3 days and archived ones', () => {
    const quota = habit({ id: 'q', frequency: { type: 'times_per_week', count: 3 } })
    const two = habit({ id: 't', frequency: { type: 'specific_days', days: [1, 2] } })
    const gone = habit({ id: 'g', archivedAt: '2026-12-01T00:00:00.000Z' })
    expect(pickChallenge([quota, two, gone], [], monday)).toBeNull()
  })
  it('ignores logs made this week when picking', () => {
    const later = [...logs, ...range(monday, 4).map((d) => log('p', d))]
    expect(pickChallenge([read, protein], later, monday)?.target).toBe(4)
  })
  it('tracks the week day by day and is won at the target', () => {
    const week = [log('p', '2026-12-14'), log('p', '2026-12-15'), log('p', '2026-12-17')]
    const c = weeklyChallenge([read, protein], [...logs, ...week], monday, TODAY)!
    expect(c.habitName).toBe('Protein 145 g')
    expect(c.days).toEqual(['done', 'done', 'open', 'done', 'open', 'future', 'future'])
    expect(c.landed).toBe(3)
    expect(c.won).toBe(false)
    expect(c.daysLeft).toBe(3)
    const more = weeklyChallenge(
      [read, protein],
      [...logs, ...week, log('p', TODAY)],
      monday,
      TODAY,
    )!
    expect(more.won).toBe(true)
  })
  it('marks closed days missed', () => {
    const c = weeklyChallenge([read, protein], logs, '2026-12-07', TODAY)!
    expect(c.days.slice(0, 4).every((d) => d === 'missed' || d === 'done')).toBe(true)
    expect(c.daysLeft).toBe(0)
  })
  it('keeps one challenge per week in the history', () => {
    const history = challengeHistory([read, protein], logs, '2026-11-20', TODAY)
    expect(history.map((c) => c.monday)).toEqual([
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
    ])
  })
})

describe('badges', () => {
  it('Comeback: a win straight after a loss, paused days in between stepped over', () => {
    const days: Day[] = [
      won('2026-12-01'),
      lost('2026-12-02'),
      { date: '2026-12-03', paused: 'rest' },
      won('2026-12-04'),
      won('2026-12-05'),
    ]
    expect(comebackDates(days)).toEqual(['2026-12-04'])
    expect(comebackDates([won('2026-12-01'), won('2026-12-02')])).toEqual([])
  })
  it('Early finish: every tick that day logged that day before 18:00', () => {
    const days = [won('2026-12-01'), won('2026-12-02'), won('2026-12-03'), lost('2026-12-04')]
    const logs = [
      log('a', '2026-12-01', true, '2026-12-01T09:00:00'),
      log('b', '2026-12-01', true, '2026-12-01T17:59:00'),
      log('a', '2026-12-02', true, '2026-12-02T18:01:00'),
      // Logged late, the next morning: not early.
      log('a', '2026-12-03', true, '2026-12-04T07:00:00'),
      log('a', '2026-12-04', true, '2026-12-04T07:00:00'),
    ]
    expect(earlyFinishDates(days, logs)).toEqual(['2026-12-01'])
  })
  it('Perfect week: all seven days of a Monday-to-Sunday week won', () => {
    const full = range('2026-11-30', 7).map(won)
    expect(perfectWeeks(full, TODAY)).toEqual(['2026-11-30'])
    const gap = [
      ...range('2026-11-30', 6).map(won),
      { date: '2026-12-06', paused: 'rest' as const },
    ]
    expect(perfectWeeks(gap, TODAY)).toEqual([])
    // This week is not over.
    expect(perfectWeeks(range('2026-12-14', 5).map(won), TODAY)).toEqual([])
  })
  it('10k steps all week: every day of a finished week', () => {
    const steps = new Map(
      range('2026-11-30', 14).map((d) => [d, 12_000] as [string, number | null]),
    )
    steps.set('2026-12-10', 9_999)
    expect(stepsWeeks(steps, TODAY)).toEqual(['2026-11-30'])
  })
  it('Under-budget week: a finished week at or under its share, with spending logged', () => {
    const weeks = [
      { monday: '2026-11-30', spentPaise: 500, allowancePaise: 600, entries: 3 },
      { monday: '2026-12-07', spentPaise: 0, allowancePaise: 600, entries: 0 },
      { monday: '2026-12-14', spentPaise: 100, allowancePaise: 600, entries: 2 },
      { monday: '2026-11-23', spentPaise: 700, allowancePaise: 600, entries: 5 },
    ]
    expect(underBudgetWeeks(weeks, TODAY)).toEqual(['2026-11-30'])
  })
  it('puts every badge together, earned or not', () => {
    const input: BadgeInput = {
      today: TODAY,
      days: [lost('2026-12-01'), won('2026-12-02')],
      logs: [log('a', '2026-12-02', true, '2026-12-02T10:00:00')],
      challenges: [],
      recordDates: ['2026-12-12', '2026-11-02'],
      moneyWeeks: [],
      steps: new Map(),
      savings: [
        { name: 'Emergency fund', percent: 55 },
        { name: 'Trip', percent: 20 },
      ],
    }
    const badges = computeBadges(input)
    const by = Object.fromEntries(badges.map((b) => [b.id, b]))
    expect(badges).toHaveLength(9)
    expect(by.comeback).toMatchObject({ earned: true, count: 1, lastOn: '2026-12-02' })
    expect(by.early?.earned).toBe(true)
    expect(by.trainRecord).toMatchObject({ earned: true, count: 2, lastOn: '2026-12-12' })
    expect(by.fundHalf).toMatchObject({ earned: true, goalName: 'Emergency fund' })
    expect(by.fundFull?.earned).toBe(false)
    expect(by.special?.earned).toBe(false)
    expect(by.perfectWeek?.earned).toBe(false)
  })
})

describe('win moment', () => {
  it('names a new belt, the next one and the gap to the best', () => {
    expect(winMoment({ run: 7, best: 14, wins: 62 })).toEqual({
      run: 7,
      best: 14,
      wins: 62,
      newBelt: 7,
      nextBelt: 14,
      toTieBest: 7,
      newRank: null,
    })
    expect(winMoment({ run: 15, best: 15, wins: 75 })).toMatchObject({
      newBelt: null,
      toTieBest: 0,
      newRank: 2,
    })
  })
  it('shows once a day, only when won', () => {
    expect(shouldShowWin('won', TODAY, null)).toBe(true)
    expect(shouldShowWin('won', TODAY, TODAY)).toBe(false)
    expect(shouldShowWin('won', TODAY, '2026-12-17')).toBe(true)
    expect(shouldShowWin('pending', TODAY, null)).toBe(false)
  })
})

describe('inspiration', () => {
  const quotes = [
    { id: 'a', text: 'A', speaker: 'S', source: 'X', tags: ['behind'] },
    { id: 'b', text: 'B', speaker: 'S', source: 'X', tags: [] },
    { id: 'c', text: 'C', speaker: 'S', source: 'X', tags: ['comeback'] },
  ]
  it('keeps one quote all day and walks the list without repeats', () => {
    expect(quoteOfDay(quotes, TODAY)).toEqual(quoteOfDay(quotes, TODAY))
    const three = range(TODAY, 3).map((d) => quoteOfDay(quotes, d)?.id)
    expect(new Set(three).size).toBe(3)
    expect(quoteOfDay([], TODAY)).toBeNull()
  })
  it('prefers tagged quotes, falling back to all', () => {
    expect(quoteOfDay(quotes, TODAY, 'comeback')?.id).toBe('c')
    expect(quoteOfDay(quotes, TODAY, 'nothing')).not.toBeNull()
  })
  it('unlocks stories by best run, and the comeback one after a loss', () => {
    const stories = [
      { id: 's7', title: '', summary: '', source: '', unlockAtRun: 7 },
      { id: 's3', title: '', summary: '', source: '', unlockAtRun: 3 },
      { id: 'back', title: '', summary: '', source: '', unlockAtRun: 0 },
    ]
    expect(storyShelf(stories, 5, false).map((s) => [s.story.id, s.unlocked])).toEqual([
      ['back', false],
      ['s3', true],
      ['s7', false],
    ])
    expect(storyShelf(stories, 5, true)[0]?.unlocked).toBe(true)
    expect(comebackStory(stories)?.id).toBe('back')
    expect(comebackStory([])).toBeNull()
  })
  it('says what is left to land', () => {
    const status = (h: Habit, value?: number): TodayHabitStatus => ({
      habit: h,
      due: true,
      completed: false,
      value,
      streak: 0,
      best: 0,
      progress: 0,
    })
    const steps = habit({
      id: 's',
      name: '10k steps',
      type: 'quantity',
      targetValue: 10_000,
      unit: 'steps',
    })
    const protein = habit({
      id: 'p',
      name: 'Protein 145 g',
      type: 'quantity',
      targetValue: 145,
      unit: 'g',
    })
    expect(toLandText([status(steps, 6204), status(protein, 93)])).toBe(
      '3,796 steps and 52 g protein',
    )
    expect(toLandText([status(habit({ name: 'Read' }))])).toBe('Read')
    expect(toLandText([])).toBe('')
  })
})
