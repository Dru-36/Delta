import { describe, expect, it } from 'vitest'
import type { DayRecord } from '../../life/data/dayRules'
import type { Habit, HabitLog, TodayHabitStatus } from '../../life/features/habits/types'
import {
  bandView,
  dayCell,
  frequencyText,
  habitDots,
  lastDates,
  reviewLine,
  ruleLine,
  toGoText,
} from './habitView'

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Read',
  type: 'boolean',
  frequency: { type: 'daily' },
  sortOrder: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

const day = (date: string, over: Partial<DayRecord> = {}): DayRecord => ({
  date,
  nonNegotiables: [],
  safeToSpendPaise: 0,
  misses: [],
  ...over,
})

describe('frequencyText', () => {
  it('words each rule', () => {
    expect(frequencyText({ type: 'daily' })).toBe('Every day')
    expect(frequencyText({ type: 'times_per_week', count: 5 })).toBe('5 times a week')
    expect(frequencyText({ type: 'times_per_week', count: 1 })).toBe('Once a week')
    expect(frequencyText({ type: 'times_per_month', count: 2 })).toBe('Twice a month')
  })
  it('lists specific days Monday first', () => {
    expect(frequencyText({ type: 'specific_days', days: [0, 3, 1] })).toBe('Mon, Wed, Sun')
    expect(frequencyText({ type: 'specific_days', days: [] })).toBe('No days chosen')
    expect(frequencyText({ type: 'specific_days', days: [0, 1, 2, 3, 4, 5, 6] })).toBe('Every day')
  })
})

describe('ruleLine', () => {
  it('puts the target before the frequency', () => {
    expect(ruleLine(habit({ type: 'quantity', targetValue: 8, unit: 'glasses' }))).toBe(
      '8 glasses · Every day',
    )
    expect(ruleLine(habit({ frequency: { type: 'times_per_week', count: 5 } }))).toBe(
      '5 times a week',
    )
  })
})

describe('toGoText', () => {
  const status = (h: Habit, value?: number): TodayHabitStatus => ({
    habit: h,
    due: true,
    completed: false,
    value,
    streak: 0,
    best: 0,
    progress: 0,
  })
  it('shows amounts against the target', () => {
    expect(toGoText(status(habit({ type: 'quantity', targetValue: 8, unit: 'glasses' }), 3))).toBe(
      '3 of 8 glasses',
    )
    expect(toGoText(status(habit({ type: 'timer', targetValue: 30, unit: 'minutes' })))).toBe(
      '0 of 30 minutes',
    )
    expect(toGoText(status(habit()))).toBe('To do')
  })
})

describe('bandView', () => {
  it('is on track while open, counting what is left', () => {
    expect(bandView({ state: 'pending', due: 6, done: 4, run: 6 })).toMatchObject({
      tone: 'win',
      headline: 'On track to win',
      sub: '2 to go before midnight.',
      open: true,
    })
    expect(bandView({ state: 'pending', due: 3, done: 2, run: 0 }).sub).toBe(
      'One to go before midnight.',
    )
    expect(bandView({ state: 'pending', due: 3, done: 0, run: 0 }).headline).toBe('Day open')
  })
  it('names a won day with its run', () => {
    expect(bandView({ state: 'won', due: 3, done: 3, run: 7 }).headline).toBe('Day won · run 7')
    expect(bandView({ state: 'won', due: 3, done: 3, run: 0 }).headline).toBe('Day won')
  })
  it('says a day was lost, with the count', () => {
    expect(bandView({ state: 'lost', due: 6, done: 4, run: 0 })).toMatchObject({
      tone: 'warn',
      headline: 'Day lost',
      sub: '4 of 6 done.',
    })
  })
  it('names the pause and keeps the run', () => {
    expect(bandView({ state: 'paused', due: 6, done: 0, paused: 'travel', run: 6 })).toMatchObject({
      tone: 'rest',
      headline: 'Paused · Vacation',
      sub: 'Not scored. Run 6 carries on.',
      open: false,
    })
  })
  it('does not score a day with nothing due', () => {
    const view = bandView({ state: 'unscored', due: 0, done: 0, run: 2 })
    expect(view.headline).toBe('Nothing due')
    expect(view.open).toBe(false)
  })
})

describe('reviewLine', () => {
  it('pads the hour and defaults to 20:00', () => {
    expect(reviewLine(undefined, 9)).toBe('Review opens at 20:00')
    expect(reviewLine(7, 6)).toBe('Review opens at 07:00')
    expect(reviewLine(20, 20)).toBe('Review open till 23:00')
    expect(reviewLine(20, 23)).toBe('Review closed at 23:00')
  })
})

describe('dayCell', () => {
  const today = '2026-06-10'
  it('reads the verdict, pause and pending states', () => {
    expect(dayCell(day('2026-06-01', { verdict: 'won' }), '2026-06-01', today)).toBe('won')
    expect(dayCell(day('2026-06-01', { verdict: 'lost' }), '2026-06-01', today)).toBe('lost')
    expect(dayCell(day('2026-06-01', { paused: 'rest' }), '2026-06-01', today)).toBe('paused')
    expect(dayCell(day('2026-06-08'), '2026-06-08', today)).toBe('pending')
    expect(dayCell(day('2026-06-01', { unscored: true }), '2026-06-01', today)).toBe('none')
    expect(dayCell(undefined, '2026-06-01', today)).toBe('none')
  })
})

describe('habitDots', () => {
  const today = '2026-06-10'
  const log = (date: string, over: Partial<HabitLog> = {}): HabitLog => ({
    habitId: 'h1',
    date,
    completed: true,
    loggedAt: '',
    ...over,
  })
  it('marks done, missed, open and not-due days', () => {
    const dots = habitDots(
      habit(),
      [log('2026-06-10'), log('2026-06-09', { completed: false, missed: true }), log('2026-06-05')],
      today,
      7,
    )
    expect(lastDates(today, 7)[0]).toBe('2026-06-04')
    // 4 Jun closed and missed, 5 Jun done, 6-8 Jun still in grace, 9 Jun marked missed, 10 Jun done.
    expect(dots).toEqual(['missed', 'done', 'open', 'open', 'open', 'missed', 'done'])
  })
  it('treats days before the habit existed and excused days as off', () => {
    const young = habit({ createdAt: '2026-06-09T08:00:00.000Z' })
    const dots = habitDots(
      young,
      [log('2026-06-10', { completed: false, excused: 'rest' })],
      today,
      3,
    )
    expect(dots).toEqual(['off', 'open', 'off'])
  })
})

describe('ruleLine source', () => {
  it('says where an auto habit ticks from', () => {
    const a = (source: 'workout' | 'sleep' | 'steps' | 'protein' | 'no_spend') =>
      ruleLine(habit({ auto: { source } }))
    expect(a('workout')).toBe('Every day · from workout')
    expect(a('sleep')).toBe('Every day · from Fitbit')
    expect(a('steps')).toBe('Every day · from Fitbit')
    expect(a('protein')).toBe('Every day · from food log')
    expect(a('no_spend')).toBe('Every day · from money')
  })
  it('says set by you after a tap, and nothing for a manual habit', () => {
    expect(ruleLine(habit({ auto: { source: 'steps' } }), 'user')).toBe('Every day · set by you')
    expect(ruleLine(habit({ auto: { source: 'steps' } }), 'auto')).toBe('Every day · from Fitbit')
    expect(ruleLine(habit(), 'user')).toBe('Every day')
  })
})
