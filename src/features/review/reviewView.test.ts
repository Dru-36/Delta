import { describe, expect, it } from 'vitest'
import type { Habit, TodayHabitStatus } from '../../life/features/habits/types'
import type { AutoGoals, DayFacts } from '../../life/services/autoFacts'
import { shiftISODate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import {
  amountStep,
  badgeCount,
  closeLabel,
  closesLine,
  effectiveMarks,
  finishRowView,
  isAmountHabit,
  isFitbitHabit,
  liveValue,
  type Mark,
  overnightDetail,
  overnightShows,
  partRows,
  partsLine,
  partsSub,
  phoneNote,
  reviewBandLine,
  reviewComplete,
  reviewGate,
  reviewGroups,
  reviewRows,
  settledLeft,
  settledLine,
  settlesLine,
  stampLine,
  stepAmount,
  syncedLine,
  undecidedCount,
  waitingLeft,
  waitingOutcome,
  waitingPhrase,
  waitingTitle,
  windowLine,
  longDayLabel,
  reviewSubLine,
} from './reviewView'

const status = (id: string, over: Partial<TodayHabitStatus> = {}): TodayHabitStatus => ({
  habit: { id, name: id, type: 'boolean', frequency: { type: 'daily' } } as Habit,
  due: true,
  completed: false,
  streak: 0,
  best: 0,
  progress: 0,
  ...over,
})

describe('reviewGate', () => {
  it('opens today only from the review hour', () => {
    expect(reviewGate('2026-12-18', '2026-12-18', 19, 20)).toBe('too-early')
    expect(reviewGate('2026-12-18', '2026-12-18', 20, 20)).toBe('open')
  })
  it('opens a day in grace at any hour, closes older and future days', () => {
    expect(reviewGate('2026-12-17', '2026-12-18', 8, 20)).toBe('open')
    expect(reviewGate('2026-12-10', '2026-12-18', 21, 20)).toBe('closed')
    expect(reviewGate('2026-12-19', '2026-12-18', 21, 20)).toBe('closed')
  })
})

describe('reviewRows and completeness', () => {
  const rows = reviewRows([
    status('a'),
    status('b', { completed: true }),
    status('c', { due: false }),
    status('d', { excused: 'rest' }),
  ])
  it('asks only about due, undone, not set-aside habits', () => {
    expect(rows.map((r) => r.habit.id)).toEqual(['a'])
  })
  it('is complete once each row is done, missed or set aside: a reason is optional', () => {
    const missed: Record<string, Mark> = { a: { kind: 'missed' } }
    expect(reviewComplete(rows, {})).toBe(false)
    expect(undecidedCount(rows, {})).toBe(1)
    expect(reviewComplete(rows, missed)).toBe(true)
    expect(undecidedCount(rows, missed)).toBe(0)
    expect(reviewComplete(rows, { a: { kind: 'done' } })).toBe(true)
    expect(reviewComplete(rows, { a: { kind: 'rest', pause: 'sick' } })).toBe(true)
  })
})

describe('stampLine', () => {
  it('names the run when won', () => {
    expect(stampLine({ won: true, done: 3, due: 3, run: 4, topReason: null })).toBe('Run 4 days')
  })
  it('names the top reason when lost', () => {
    expect(stampLine({ won: false, done: 2, due: 3, run: 0, topReason: 'Forgot' })).toBe(
      '1 habit not done. Top reason: Forgot.',
    )
  })
})

const habit = (over: Partial<Habit>): Habit =>
  ({ id: 'h', name: 'H', type: 'boolean', frequency: { type: 'daily' }, ...over }) as Habit
const facts = (over: Partial<DayFacts> = {}): DayFacts => ({
  workout: false,
  asleepMinutes: null,
  steps: null,
  proteinG: null,
  spentCategoryIds: new Set(),
  ...over,
})
const goals: AutoGoals = { stepsGoal: 8000, proteinGoal: 120 }

describe('reviewGroups', () => {
  it('sorts rows by where they stand and keeps done ones read-only', () => {
    const open = new Map<string, 'manual' | 'waiting' | 'missed'>([
      ['a', 'manual'],
      ['b', 'waiting'],
      ['c', 'missed'],
    ])
    const g = reviewGroups(
      [
        status('a'),
        status('b'),
        status('c'),
        status('d', { completed: true }),
        status('e', { excused: 'rest' }),
      ],
      open,
    )
    expect(g.needs.map((r) => r.habit.id)).toEqual(['a'])
    expect(g.waiting.map((r) => r.habit.id)).toEqual(['b'])
    expect(g.settled.map((r) => r.habit.id)).toEqual(['c'])
    expect(g.done.map((r) => r.habit.id)).toEqual(['d'])
  })
})

describe('waiting rows', () => {
  const rows = [status('a'), status('w')]
  const waiting = new Set(['w'])
  it('count as decided while they stay on Wait', () => {
    const marks: Record<string, Mark> = { a: { kind: 'done' } }
    expect(reviewComplete(rows, marks, waiting)).toBe(true)
    expect(waitingLeft([rows[1]!], marks)).toBe(1)
  })
  it('are decided once marked missed, and leave Wait', () => {
    const marks: Record<string, Mark> = { a: { kind: 'done' }, w: { kind: 'missed' } }
    expect(undecidedCount(rows, marks, waiting)).toBe(0)
    expect(waitingLeft([rows[1]!], marks)).toBe(0)
  })
  it('settled rows lose the day unless set aside', () => {
    expect(settledLeft([status('s')], {})).toBe(1)
    expect(settledLeft([status('s')], { s: { kind: 'rest', pause: 'sick' } })).toBe(0)
  })
})

describe('closeLabel', () => {
  it('counts what is left, then what is waiting', () => {
    expect(closeLabel(2, 1)).toBe('2 to decide')
    expect(closeLabel(0, 1)).toBe('Close the day · 1 waiting')
    expect(closeLabel(0, 0)).toBe('Close the day')
  })
})

describe('amount habits', () => {
  const water = habit({ id: 'w', type: 'quantity', targetValue: 3, unit: 'L' })
  it('step in halves for small targets and whole numbers for larger ones', () => {
    expect(amountStep(3)).toBe(0.5)
    expect(amountStep(8)).toBe(1)
    expect(amountStep(500)).toBe(10)
    expect(stepAmount(2.5, 1, 3)).toBe(3)
    expect(stepAmount(0, -1, 3)).toBe(0)
  })
  it('tick on reaching the target, with the real value', () => {
    const rows = [status('w', { habit: water })]
    expect(isAmountHabit(water)).toBe(true)
    expect(isAmountHabit(habit({}))).toBe(false)
    expect(effectiveMarks(rows, {}, { w: 2.5 }).w).toBeUndefined()
    expect(effectiveMarks(rows, {}, { w: 3 }).w).toEqual({ kind: 'done' })
    expect(effectiveMarks(rows, { w: { kind: 'missed' } }, { w: 3 }).w).toEqual({ kind: 'missed' })
  })
})

describe('live values', () => {
  const steps = habit({ auto: { source: 'steps' } })
  it('show steps against the goal', () => {
    const live = liveValue(steps, facts({ steps: 6240 }), goals)!
    expect(live.value).toBe('6,240')
    expect(live.goal).toBe('8,000')
    expect(live.toGo).toBe('1,760 to go')
    expect(Math.round(live.ratio * 100)).toBe(78)
  })
  it('show sleep as hours and minutes and protein in grams', () => {
    expect(
      liveValue(habit({ auto: { source: 'sleep' } }), facts({ asleepMinutes: 442 }), goals),
    ).toMatchObject({
      value: '7 h 22 m',
      goal: '7 h 00 m',
      toGo: 'Goal reached',
    })
    expect(
      liveValue(habit({ auto: { source: 'protein' } }), facts({ proteinG: 90 }), goals)?.toGo,
    ).toBe('30 g to go')
  })
  it('have nothing for no data or other sources', () => {
    expect(liveValue(steps, facts(), goals)).toBeNull()
    expect(liveValue(habit({ auto: { source: 'workout' } }), facts(), goals)).toBeNull()
  })
  it('words a settled miss', () => {
    expect(settledLine(steps, facts({ steps: 5980 }), goals)).toBe('Missed at 1 AM · 5,980 / 8,000')
    expect(settledLine(habit({ auto: { source: 'workout' } }), facts(), goals)).toBe(
      'Missed at 1 AM · no workout',
    )
  })
  it('says the outcome of waiting', () => {
    expect(waitingOutcome([steps], goals)).toBe(
      "If steps reach 8,000 the day is won. If not, it's stamped lost at 1 AM.",
    )
    expect(waitingTitle([steps])).toBe('Waiting on Fitbit')
    expect(waitingTitle([habit({ auto: { source: 'workout' } })])).toBe('Waiting for 1 AM')
  })
})

describe('headers', () => {
  it('counts the review window down', () => {
    expect(windowLine(new Date(2026, 11, 19, 20, 30), 20)).toBe('Open till 23:00 · 2h 30m left')
    expect(windowLine(new Date(2026, 11, 19, 22, 59), 20)).toBe('Open till 23:00 · 1m left')
    expect(windowLine(new Date(2026, 11, 19, 23, 0), 20)).toBe('Window closed at 23:00')
  })
  it('names the night a past day closes', () => {
    // Thu 17 Dec + 4 days = Mon 21 Dec.
    expect(closesLine('2026-12-17')).toBe('Closes Mon night')
  })
  it('formats a sync time', () => {
    expect(syncedLine(null)).toBe('Fitbit has not synced yet')
    expect(syncedLine(new Date(2026, 11, 19, 19, 40).toISOString())).toBe('Fitbit synced 19:40')
  })
})

describe('band lines and badge', () => {
  it('shows what needs you and what is syncing', () => {
    expect(reviewBandLine(2, 1)).toEqual({
      button: 'Review · 2 need you',
      sub: '2 need you · 1 still syncing',
    })
    expect(reviewBandLine(0, 1).button).toBe('Review the day')
    expect(reviewBandLine(0, 0).sub).toBe('Nothing left to decide')
  })
  it('titles open days by how they stand', () => {
    const base = {
      date: '2026-12-17',
      toDecide: 1,
      lost: false,
      closesTonight: false,
      isToday: false,
    }
    expect(finishRowView({ ...base, closesTonight: true })).toMatchObject({
      title: 'Thu 17 Dec',
      line: 'Closes tonight · 1 to decide',
      tone: 'warn',
    })
    expect(finishRowView({ ...base, lost: true, toDecide: 2 })).toMatchObject({
      line: 'Lost · 2 to log · till Mon',
      tone: 'lost',
    })
    expect(finishRowView({ ...base, isToday: true }).title).toBe('Today')
  })
  it('counts open days, and today only from the review hour', () => {
    const openDays = [{ toDecide: 1 }, { toDecide: 2 }]
    const args = { openDays, todayToDecide: 2, startHour: 20, todayInList: false }
    expect(badgeCount({ ...args, hour: 19 })).toBe(3)
    expect(badgeCount({ ...args, hour: 20 })).toBe(5)
    expect(badgeCount({ ...args, hour: 23, todayInList: true })).toBe(3)
  })
  it('shows Settled overnight from 01:00 to 12:00', () => {
    expect(overnightShows(0)).toBe(false)
    expect(overnightShows(1)).toBe(true)
    expect(overnightShows(11)).toBe(true)
    expect(overnightShows(12)).toBe(false)
  })
  it('details the auto habits of a settled day', () => {
    expect(
      overnightDetail(
        [habit({ auto: { source: 'steps' } }), habit({ auto: { source: 'workout' } })],
        facts({ steps: 8412 }),
        goals,
      ),
    ).toBe('Steps 8,412')
  })
})

describe('a habit with workout and steps', () => {
  const combo = {
    id: 'pp',
    name: 'Morning Workout',
    type: 'boolean',
    frequency: { type: 'daily' },
    sortOrder: 0,
    createdAt: '',
    auto: { source: 'workout', and: [{ source: 'steps', goal: 7500 }] },
  } as Habit
  const g: AutoGoals = { stepsGoal: 10000, proteinGoal: null }
  const f = (over: Partial<DayFacts>): DayFacts => ({
    workout: false,
    asleepMinutes: null,
    steps: null,
    proteinG: null,
    spentCategoryIds: new Set(),
    ...over,
  })

  it('lists each part, and Today reads them on one line', () => {
    const rows = partRows(combo, f({ workout: true, steps: 6240 }), g)!
    expect(rows.map((r) => [r.label, r.text, r.met])).toEqual([
      ['Workout', 'Done', true],
      ['Steps', '6,240 / 7,500', false],
    ])
    expect(partsLine(rows)).toBe('Workout ✓ · 6,240 / 7,500')
    expect(partsSub(rows)).toBe('1 of 2 parts met · 1,260 steps to go')
    expect(liveValue(combo, f({ steps: 6240 }), g)).toBeNull()
  })

  it('names what was short at 1 AM, and what is still needed', () => {
    expect(settledLine(combo, f({ workout: true, steps: 7000 }), g)).toBe(
      'Missed at 1 AM · steps 7,000 / 7,500',
    )
    expect(settledLine(combo, f({ steps: 9000 }), g)).toBe('Missed at 1 AM · no workout')
    expect(waitingPhrase(combo, g, f({ workout: true, steps: 6240 }))).toBe('steps reach 7,500')
    expect(waitingPhrase(combo, g)).toBe('a workout is finished and steps reach 7,500')
    expect(isFitbitHabit(combo)).toBe(true)
  })
})

describe('the review header', () => {
  it('reads the date in full', () => {
    expect(longDayLabel('2026-01-12')).toBe('Monday 12 January')
  })
  it('says how many are done and when the window closes', () => {
    const base = { done: 2, due: 4, date: '2026-12-19', today: '2026-12-19', startHour: 20 }
    expect(reviewSubLine({ ...base, now: new Date(2026, 11, 19, 21, 0) })).toBe(
      '2 of 4 done · open till 23:00',
    )
    expect(reviewSubLine({ ...base, now: new Date(2026, 11, 19, 23, 5) })).toBe(
      '2 of 4 done · window closed at 23:00',
    )
    expect(reviewSubLine({ ...base, today: '2026-12-20', now: new Date(2026, 11, 20, 9) })).toMatch(
      /^2 of 4 done · closes \w{3} night$/,
    )
  })
})

describe('phone times', () => {
  const h = habit({ auto: { source: 'phone_times', upBy: '08:30', downBy: '23:00' } })
  const today = todayISODate()
  const yesterday = shiftISODate(today, -1)

  it('shows the morning as done and the night as still to come', () => {
    const f = facts({ date: today, phone: { up: 679 } })
    const rows = partRows(h, f, goals)!
    expect(rows.map((r) => [r.label, r.text, r.met])).toEqual([
      ['No phone before 08:30', '11:19', true],
      ['Phone down by 23:00', 'Tonight', false],
    ])
    expect(partsLine(rows)).toBe('Morning ✓ · Phone down')
    expect(settlesLine(h, f)).toBe('settles tomorrow morning')
    expect(waitingTitle([h])).toBe('Waiting for morning')
    expect(waitingOutcome([h], goals, f)).toBe(
      "If your phone is down by 23:00 the day is won. If not, it's stamped lost by morning.",
    )
    expect(phoneNote(h, f)).toMatch(/after 23:00/)
  })
  it('says which time was broken, and by how much', () => {
    const f = facts({ date: yesterday, phone: { up: 480, down: 1548 } })
    expect(partRows(h, f, goals)!.map((r) => r.text)).toEqual([
      '08:00 · 30 min early',
      '01:48 · 2 h 48 min late',
    ])
    expect(settledLine(h, f, goals)).toBe('Missed · settled this morning')
    expect(phoneNote(h, f)).toMatch(/before 08:30/)
  })
  it('leaves other habits as they were', () => {
    const steps = habit({ auto: { source: 'steps' } })
    expect(settlesLine(steps, facts({ date: today }))).toBe('settles at 1 AM')
    expect(phoneNote(steps, facts({ date: today }))).toBeNull()
  })
})
