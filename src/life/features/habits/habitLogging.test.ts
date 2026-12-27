/**
 * Logging tests: race numbers, amount steps and cells, new completions,
 * the day count, and when a streak is really a new personal best.
 */

import { describe, expect, it } from 'vitest'
import { isNewPersonalBest } from './habitMetrics'
import {
  amountStep,
  dayCount,
  formatRaceNumber,
  newlyCompleted,
  raceNumbers,
  unitCells,
} from './habitLogging'
import type { Habit, HabitLog, TodayHabitStatus } from './types'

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

function status(id: string, completed: boolean): TodayHabitStatus {
  return {
    habit: habit({ id }),
    due: true,
    completed,
    streak: 0,
    best: 0,
    progress: completed ? 1 : 0,
  }
}

describe('isNewPersonalBest', () => {
  it('needs three days and to beat the old best', () => {
    expect(isNewPersonalBest(12, 11)).toBe(true)
    expect(isNewPersonalBest(3, 0)).toBe(true)
    expect(isNewPersonalBest(2, 1)).toBe(false)
  })

  it('equalling or trailing the old best is not new', () => {
    expect(isNewPersonalBest(11, 11)).toBe(false)
    expect(isNewPersonalBest(5, 14)).toBe(false)
  })
})

describe('raceNumbers', () => {
  it('numbers active habits in Manage order and skips archived ones', () => {
    const numbers = raceNumbers([
      habit({ id: 'c', sortOrder: 2 }),
      habit({ id: 'a', sortOrder: 0 }),
      habit({ id: 'x', sortOrder: 1, archivedAt: '2026-09-01T00:00:00.000Z' }),
      habit({ id: 'b', sortOrder: 1 }),
    ])
    expect([...numbers.entries()]).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ])
  })

  it('pads to two digits', () => {
    expect(formatRaceNumber(4)).toBe('04')
    expect(formatRaceNumber(undefined)).toBe('')
  })
})

describe('amountStep', () => {
  it('counts small quantities one at a time', () => {
    expect(amountStep({ type: 'quantity', targetValue: 8 })).toBe(1)
  })

  it('moves timers in five-minute steps', () => {
    expect(amountStep({ type: 'timer', targetValue: 30 })).toBe(5)
    expect(amountStep({ type: 'timer', targetValue: 5 })).toBe(1)
  })

  it('rounds big quantities to a tenth of the goal', () => {
    expect(amountStep({ type: 'quantity', targetValue: 10000 })).toBe(1000)
    expect(amountStep({ type: 'quantity', targetValue: 30 })).toBe(2)
  })
})

describe('unitCells', () => {
  it('one cell per unit: logged blue, this visit red', () => {
    expect(unitCells(8, 6, 8)).toEqual([
      'logged',
      'logged',
      'logged',
      'logged',
      'logged',
      'logged',
      'added',
      'added',
    ])
  })

  it('taking some away leaves those cells empty', () => {
    expect(unitCells(4, 3, 1)).toEqual(['logged', 'empty', 'empty', 'empty'])
  })

  it('big goals split into ten cells and going over fills them all', () => {
    const cells = unitCells(30, 15, 40)
    expect(cells).toHaveLength(10)
    expect(cells.filter((cell) => cell === 'logged')).toHaveLength(5)
    expect(cells.filter((cell) => cell === 'added')).toHaveLength(5)
  })

  it('no goal, no cells', () => {
    expect(unitCells(undefined, 0, 3)).toEqual([])
  })
})

describe('newlyCompleted', () => {
  it('finds only habits that went from open to done', () => {
    const before = new Map([
      ['a', status('a', false)],
      ['b', status('b', true)],
      ['c', status('c', false)],
    ])
    const after = [status('a', true), status('b', true), status('c', false), status('d', true)]
    expect(newlyCompleted(before, after).map((row) => row.habit.id)).toEqual(['a'])
  })
})

describe('dayCount', () => {
  const today = '2026-11-03'
  const logs: HabitLog[] = [
    { habitId: 'a', date: today, completed: true, loggedAt: `${today}T08:00:00.000Z` },
  ]
  const habits = [habit({ id: 'a' }), habit({ id: 'b', sortOrder: 1 })]

  it('counts only committed habits; written lines are notes', () => {
    const day = {
      date: today,
      planAt: `${today}T07:00:00.000Z`,
      nonNegotiables: [
        { id: 'n1', text: 'Ship it', done: true },
        { id: 'n2', text: 'Call', done: false },
      ],
      safeToSpendPaise: 0,
      misses: [],
    }
    expect(dayCount(day, habits, logs, [], today)).toEqual({ done: 1, total: 2 })
  })

  it('an unplanned day counts its habits only', () => {
    expect(dayCount(undefined, habits, logs, [], today)).toEqual({ done: 1, total: 2 })
  })
})
