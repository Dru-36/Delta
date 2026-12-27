/**
 * Logging a habit: pure helpers
 * -----------------------------
 * Race numbers (a habit's place in the Manage order), the amount sheet's
 * step and unit cells, which habits a change just completed, and the day's
 * count ("Today is now 5 of 7") worked out the same way as Today's roundel.
 */

import { planHabits, type DayBlock } from '../../data/dayPlan'
import type { DayRecord } from '../../data/dayRules'
import type { Habit, HabitLog, TodayHabitStatus } from './types'

/** Active habits in Manage order, numbered from 1 like cars on a grid. */
export function raceNumbers(habits: Habit[]): Map<string, number> {
  const active = habits
    .filter((habit) => !habit.archivedAt && habit.id != null)
    .sort((a, b) => a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id)))
  return new Map(active.map((habit, index) => [habit.id as string, index + 1]))
}

/** "04": two digits, the way a race number is painted. */
export function formatRaceNumber(n: number | undefined): string {
  if (n == null || n <= 0) return ''
  return String(n).padStart(2, '0')
}

function niceStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw))
  const lead = raw / power
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * power
}

/** How much one tap of − or + moves the amount. */
export function amountStep(habit: Pick<Habit, 'type' | 'targetValue'>): number {
  const target = habit.targetValue ?? 0
  if (habit.type === 'timer') return target >= 10 ? 5 : 1
  if (target <= 20) return 1
  return niceStep(target / 10)
}

export type UnitCellState = 'logged' | 'added' | 'empty'

/** At most this many cells; larger goals split into ten equal cells. */
export const MAX_UNIT_CELLS = 12

/**
 * The row of cells over the amount: one per unit for small goals (8 glasses),
 * ten equal parts for big ones (30 minutes). `before` is what was logged when
 * the sheet opened (deep blue); what this visit adds is red. Taking some away
 * just leaves those cells empty.
 */
export function unitCells(
  target: number | undefined,
  before: number,
  after: number,
): UnitCellState[] {
  const goal = target ?? 0
  if (goal <= 0) return []
  const count = goal <= MAX_UNIT_CELLS ? Math.round(goal) : 10
  const filled = (value: number) =>
    Math.floor((Math.max(0, Math.min(value, goal)) / goal) * count + 1e-9)
  const logged = filled(Math.min(before, after))
  const total = filled(after)
  return Array.from({ length: count }, (_, i) =>
    i < logged ? 'logged' : i < total ? 'added' : 'empty',
  )
}

/** Habits complete now that were not before (both keyed by habit id). */
export function newlyCompleted(
  before: Map<string, TodayHabitStatus>,
  rows: TodayHabitStatus[],
): TodayHabitStatus[] {
  return rows.filter((row) => {
    const was = before.get(row.habit.id as string)
    return Boolean(was && !was.completed && row.completed)
  })
}

/**
 * Today's count, as Today's roundel shows it: written non-negotiables (once
 * the day is planned) plus the habits the day commits to.
 */
export function dayCount(
  day: DayRecord | undefined,
  habits: Habit[],
  logs: HabitLog[],
  blocks: DayBlock[],
  today: string,
): { done: number; total: number } {
  // Only habits decide the day, so only habits are counted (written lines are notes).
  void day
  const committed = planHabits(habits, logs, today, blocks).filter((row) => row.counts)
  return {
    done: committed.filter((row) => row.done).length,
    total: committed.length,
  }
}
