/**
 * Live reads for the habit and day screens. Each hook is a useLiveQuery over Delta's tables, so a
 * screen updates when a habit, log or day changes (here or from sync). Soft-deleted rows are left
 * out; sample rows are passed through. A hook returns undefined until its first read.
 * useHabits (active habits), useTodayHabits (a date's habit cards), useDay (a date's record and
 * verdict), useWonRun (current and best won-day run), useDays (records in a date range),
 * useHabitLogs (logs in a date range), useSettings.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import type { DayOff } from '../data/dayOff'
import { bestWonRun, isInGrace, wonRun, type DayRecord } from '../data/dayRules'
import { todayStatusFromRows } from '../features/habits/habitMetrics'
import type { AppSettings } from '../features/finance/types'
import type { Habit, HabitLog, TodayHabitStatus } from '../features/habits/types'
import { todayISODate } from '../shared/lib/money'
import { scoreFrom } from './dayStore'
import { listDayOffs } from './dayOffs'
import { getSettings } from './settings'
import { allBlocks, allDays, allHabits, allLogs, getDay } from './store'

const inListOrder = (a: Habit, b: Habit) =>
  a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id))

/** Habits in list order; archived ones only when asked for. */
export function useHabits(includeArchived = false): Habit[] | undefined {
  return useLiveQuery(async () => {
    const habits = await allHabits()
    return habits.filter((habit) => includeArchived || !habit.archivedAt).sort(inListOrder)
  }, [includeArchived])
}

/**
 * A date's habit cards: each active habit due that day (or done or excused), with its done state,
 * amount, current streak, best streak and progress (check-in habits also carry their check-ins).
 */
export function useTodayHabits(date: string): TodayHabitStatus[] | undefined {
  return useLiveQuery(async () => {
    const [habits, logs] = await Promise.all([allHabits(), allLogs()])
    return todayStatusFromRows(habits, logs, date)
  }, [date])
}

/** Where a day stands: its verdict, or why it has none yet. */
export type DayState = 'won' | 'lost' | 'pending' | 'unscored' | 'paused'

export interface DayView {
  date: string
  /** The stored record; absent when nothing was ever saved for the date. */
  record: DayRecord | undefined
  state: DayState
  /** Habits the day committed to, and how many are done. */
  habitsDue: number
  habitsDone: number
  /** A finished day still open for late logging. */
  inGrace: boolean
}

/** A date's record, its verdict state and its habit count. */
export function useDay(date: string): DayView | undefined {
  return useLiveQuery(async () => {
    const [record, habits, logs, blocks] = await Promise.all([
      getDay(date),
      allHabits(),
      allLogs(),
      allBlocks(),
    ])
    const score = scoreFrom(
      habits,
      logs,
      blocks.filter((block) => block.date === date),
      date,
    )
    const state: DayState = record?.paused
      ? 'paused'
      : record?.verdict
        ? record.verdict
        : record?.unscored || score.due === 0
          ? 'unscored'
          : 'pending'
    return {
      date,
      record,
      state,
      habitsDue: score.due,
      habitsDone: score.done,
      inGrace: isInGrace(date, todayISODate()),
    }
  }, [date])
}

/** The current run of won days ending today (or yesterday), and the longest ever. */
export function useWonRun(today: string): { run: number; best: number } | undefined {
  return useLiveQuery(async () => {
    const days = await allDays()
    return { run: wonRun(days, today), best: bestWonRun(days, today) }
  }, [today])
}

/** Day records from one date to another, both included, oldest first (a month grid). */
export function useDays(from: string, to: string): DayRecord[] | undefined {
  return useLiveQuery(async () => {
    const days = await allDays()
    return days
      .filter((day) => day.date >= from && day.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [from, to])
}

/** The life settings, defaults filled in. */
export function useSettings(): AppSettings | undefined {
  return useLiveQuery(() => getSettings(), [])
}

/** Habit logs from one date to another, both included (the dots under each habit). */
export function useHabitLogs(from: string, to: string): HabitLog[] | undefined {
  return useLiveQuery(async () => {
    const logs = await allLogs()
    return logs.filter((log) => log.date >= from && log.date <= to)
  }, [from, to])
}

/** Every day off, oldest first. */
export function useDayOffs(): DayOff[] | undefined {
  return useLiveQuery(() => listDayOffs(), [])
}
