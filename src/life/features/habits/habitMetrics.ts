/**
 * Habit math (no database)
 * ------------------------
 * These helpers answer questions like “is this habit due today?” and
 * “how long is the streak?” Screens and services pass in already-loaded
 * rows so the same rules can be unit-tested without IndexedDB.
 */

import { parseISODate, toISODate } from '../../shared/lib/money'
import { checkinProgress, isCheckinHabit, requiredCheckins } from './checkins'
import { isInGrace } from '../../data/dayRules'
import type { CompletionPeriod, Habit, HabitLog, TodayHabitStatus, WeeklyTrendPoint } from './types'

/** Builds a map of YYYY-MM-DD → log for one habit. */
export function indexLogsByDate(logs: HabitLog[]): Map<string, HabitLog> {
  const map = new Map<string, HabitLog>()
  for (const log of logs) {
    map.set(log.date, log)
  }
  return map
}

/** Calendar date (YYYY-MM-DD) from a habit's createdAt timestamp. */
export function habitStartDate(habit: Habit): string {
  return habit.createdAt.slice(0, 10)
}

/** Adds (or subtracts) whole days from a YYYY-MM-DD string. */
export function addDays(isoDate: string, delta: number): string {
  const date = parseISODate(isoDate)
  date.setDate(date.getDate() + delta)
  return toISODate(date)
}

/** Sunday of the week containing isoDate (local calendar). */
export function weekStartSunday(isoDate: string): string {
  const date = parseISODate(isoDate)
  date.setDate(date.getDate() - date.getDay())
  return toISODate(date)
}

function weekday(isoDate: string): number {
  return parseISODate(isoDate).getDay()
}

function completedOn(logsByDate: Map<string, HabitLog>, isoDate: string): boolean {
  return Boolean(logsByDate.get(isoDate)?.completed)
}

function completionsInRange(
  logsByDate: Map<string, HabitLog>,
  start: string,
  endExclusive: string,
): number {
  let count = 0
  for (let day = start; day < endExclusive; day = addDays(day, 1)) {
    if (completedOn(logsByDate, day)) count += 1
  }
  return count
}

/**
 * Whether this habit is expected on isoDate.
 *
 * Daily: every day on/after createdAt.
 * Specific weekdays: only those days.
 * Times per week/month: due until this week's / month's quota is already met
 * by earlier days (so leftover days after the quota are not “misses”).
 *
 * Archived habits are never due. Days before the habit existed are never due.
 */
export function isDueOnDate(
  habit: Habit,
  isoDate: string,
  logsByDate: Map<string, HabitLog>,
): boolean {
  if (habit.archivedAt && isoDate >= habit.archivedAt.slice(0, 10)) return false
  if (isoDate < habitStartDate(habit)) return false
  // A day set aside (rest, sick, travel) is not due: streaks and rates step over it.
  if (logsByDate.get(isoDate)?.excused) return false

  const freq = habit.frequency
  if (freq.type === 'daily') return true
  if (freq.type === 'specific_days') {
    return (freq.days ?? []).includes(weekday(isoDate))
  }
  if (freq.type === 'times_per_week') {
    const quota = Math.max(freq.count ?? 1, 1)
    const start = weekStartSunday(isoDate)
    return completionsInRange(logsByDate, start, isoDate) < quota
  }
  const quota = Math.max(freq.count ?? 1, 1)
  const monthBegin = `${isoDate.slice(0, 7)}-01`
  return completionsInRange(logsByDate, monthBegin, isoDate) < quota
}

function walkDueDays(
  habit: Habit,
  start: string,
  end: string,
  logsByDate: Map<string, HabitLog>,
  visit: (day: string, due: boolean, done: boolean) => void,
): void {
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const due = isDueOnDate(habit, day, logsByDate)
    visit(day, due, completedOn(logsByDate, day))
  }
}

/**
 * A due day that was clearly not done: any habit marked missed on purpose (the evening
 * review or Missed on a past day), a yes/no habit logged as not done, or a check-in habit
 * that can no longer reach its count. An unlogged day, or an amount short of its target
 * that nobody marked missed, is not (it may still be logged).
 */
function markedMissed(habit: Habit, log: HabitLog | undefined): boolean {
  if (!log || log.completed || log.excused) return false
  if (log.missed) return true
  if (isCheckinHabit(habit)) return checkinProgress(habit, log).lost
  return habit.type === 'boolean'
}

/**
 * A due day not done but still in grace and not marked missed: the streak is
 * on hold over it (neither counted nor broken) until it is logged.
 */
export function isHeldDay(
  habit: Habit,
  logsByDate: Map<string, HabitLog>,
  date: string,
  today: string,
): boolean {
  return (
    isInGrace(date, today) &&
    !completedOn(logsByDate, date) &&
    !markedMissed(habit, logsByDate.get(date)) &&
    isDueOnDate(habit, date, logsByDate)
  )
}

/**
 * Consecutive due days completed, ending at today (or yesterday if today is
 * still open). A missed due day resets the count. Non-due days are skipped,
 * and so are days on hold in grace (unlogged, still loggable).
 *
 * @param today YYYY-MM-DD. Incomplete today does not break the streak.
 */
export function currentStreak(habit: Habit, logs: HabitLog[], today: string): number {
  const logsByDate = indexLogsByDate(logs)
  let cursor = today
  if (isDueOnDate(habit, today, logsByDate) && !completedOn(logsByDate, today)) {
    cursor = addDays(today, -1)
  }

  let streak = 0
  const start = habitStartDate(habit)
  while (cursor >= start) {
    const due = isDueOnDate(habit, cursor, logsByDate)
    const done = completedOn(logsByDate, cursor)
    if (!due || (!done && isHeldDay(habit, logsByDate, cursor, today))) {
      cursor = addDays(cursor, -1)
      continue
    }
    if (!done) break
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

/** Streak lengths worth marking: a week, three weeks, a month, 66 days, 100. */
export const STREAK_MILESTONES = [7, 21, 30, 66, 100]

export function isStreakMilestone(streak: number): boolean {
  return STREAK_MILESTONES.includes(streak)
}

/** Today's streak is the longest ever, and long enough to mean something. */
export function isPersonalBest(streak: number, best: number): boolean {
  return streak >= 3 && streak >= best
}

/**
 * The log just made beat the best that stood before it (3+ days). Equalling
 * an old best is not new, so it says nothing.
 */
export function isNewPersonalBest(streak: number, bestBefore: number): boolean {
  return streak >= 3 && streak > bestBefore
}

/**
 * Longest run of consecutive due-and-done days from createdAt through today.
 */
export function longestStreak(habit: Habit, logs: HabitLog[], today: string): number {
  const logsByDate = indexLogsByDate(logs)
  const start = habitStartDate(habit)
  let best = 0
  let run = 0
  walkDueDays(habit, start, today, logsByDate, (day, due, done) => {
    if (!due || (!done && isHeldDay(habit, logsByDate, day, today))) return
    if (done) {
      run += 1
      if (run > best) best = run
    } else {
      run = 0
    }
  })
  return best
}

interface RateParts {
  expected: number
  completed: number
}

function rateForFlexibleQuota(
  logsByDate: Map<string, HabitLog>,
  rangeStart: string,
  rangeEnd: string,
  bucketStart: (day: string) => string,
  nextBucket: (day: string) => string,
  quota: number,
): RateParts {
  let expected = 0
  let completed = 0
  let bucket = bucketStart(rangeStart)
  while (bucket <= rangeEnd) {
    const bucketEnd = addDays(nextBucket(bucket), -1)
    const from = bucket < rangeStart ? rangeStart : bucket
    const to = bucketEnd > rangeEnd ? rangeEnd : bucketEnd
    const done = completionsInRange(logsByDate, from, addDays(to, 1))
    expected += quota
    completed += Math.min(done, quota)
    bucket = nextBucket(bucket)
  }
  return { expected, completed }
}

function nextWeek(sunday: string): string {
  return addDays(sunday, 7)
}

function nextMonth(firstOfMonth: string): string {
  const date = parseISODate(firstOfMonth)
  date.setMonth(date.getMonth() + 1)
  return toISODate(date)
}

/**
 * Share of scheduled occurrences that were completed in a window.
 * Returns 0 when nothing was scheduled (new habit, empty period).
 */
export function completionRate(
  habit: Habit,
  logs: HabitLog[],
  period: CompletionPeriod,
  today: string,
): number {
  const range = periodRange(habit, period, today)
  return completionRateInRange(habit, logs, range.start, range.end)
}

export function periodRange(
  habit: Habit,
  period: CompletionPeriod,
  today: string,
): { start: string; end: string } {
  const created = habitStartDate(habit)
  if (period === 'all') {
    return { start: created, end: today }
  }
  if (period === 'week') {
    const start = weekStartSunday(today)
    return { start: start < created ? created : start, end: today }
  }
  const monthBegin = `${today.slice(0, 7)}-01`
  return { start: monthBegin < created ? created : monthBegin, end: today }
}

/**
 * Completion rate between two inclusive YYYY-MM-DD dates.
 */
export function completionRateInRange(
  habit: Habit,
  logs: HabitLog[],
  rangeStart: string,
  rangeEnd: string,
): number {
  if (rangeEnd < rangeStart) return 0
  const logsByDate = indexLogsByDate(logs)
  const freq = habit.frequency

  if (freq.type === 'times_per_week') {
    const { expected, completed } = rateForFlexibleQuota(
      logsByDate,
      rangeStart,
      rangeEnd,
      weekStartSunday,
      nextWeek,
      Math.max(freq.count ?? 1, 1),
    )
    return expected === 0 ? 0 : completed / expected
  }
  if (freq.type === 'times_per_month') {
    const { expected, completed } = rateForFlexibleQuota(
      logsByDate,
      rangeStart,
      rangeEnd,
      (day) => `${day.slice(0, 7)}-01`,
      nextMonth,
      Math.max(freq.count ?? 1, 1),
    )
    return expected === 0 ? 0 : completed / expected
  }

  let expected = 0
  let completed = 0
  walkDueDays(habit, rangeStart, rangeEnd, logsByDate, (_day, due, done) => {
    if (!due) return
    expected += 1
    if (done) completed += 1
  })
  return expected === 0 ? 0 : completed / expected
}

/**
 * Composite 0–100 score: 40% streak (capped at 30 days), 40% this month,
 * 20% last-30-day adherence.
 */
export function habitStrength(habit: Habit, logs: HabitLog[], today: string): number {
  const streakNorm = Math.min(currentStreak(habit, logs, today) / 30, 1)
  const monthRate = completionRate(habit, logs, 'month', today)
  const windowStart = addDays(today, -29)
  const start = windowStart < habitStartDate(habit) ? habitStartDate(habit) : windowStart
  const adherence = completionRateInRange(habit, logs, start, today)
  return Math.round((0.4 * streakNorm + 0.4 * monthRate + 0.2 * adherence) * 100)
}

/**
 * Fill progress 0–1 for today's ring. Boolean is 0 or 1. Quantity/timer is
 * value / target, capped at 1.
 */
export function todayProgress(habit: Habit, log: HabitLog | undefined): number {
  if (habit.type === 'boolean') {
    return log?.completed ? 1 : 0
  }
  if (isCheckinHabit(habit)) {
    // Done check-ins against the number needed, so "2 of 3 needed" reads full.
    if (log?.completed) return 1
    return Math.min(1, checkinProgress(habit, log).done / requiredCheckins(habit))
  }
  const target = habit.targetValue ?? 0
  if (target <= 0) return log?.completed ? 1 : 0
  const value = log?.value ?? 0
  return Math.min(1, Math.max(0, value / target))
}

/** Check-in habits: `value` is the done count, complete at the required number. */
export function isLogComplete(
  habit: Habit,
  value: number | undefined,
  completedFlag?: boolean,
): boolean {
  if (habit.type === 'boolean') return Boolean(completedFlag)
  if (isCheckinHabit(habit)) return (value ?? 0) >= requiredCheckins(habit)
  const target = habit.targetValue ?? 0
  if (target <= 0) return Boolean(completedFlag)
  return (value ?? 0) >= target
}

/**
 * Weekly completion rates for the last `weeks` weeks (oldest first).
 */
export function weeklyTrend(
  habit: Habit,
  logs: HabitLog[],
  today: string,
  weeks: number,
): WeeklyTrendPoint[] {
  const points: WeeklyTrendPoint[] = []
  const thisSunday = weekStartSunday(today)
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const start = addDays(thisSunday, -7 * i)
    const end = addDays(start, 6)
    const clippedEnd = end > today ? today : end
    const rate = clippedEnd < start ? 0 : completionRateInRange(habit, logs, start, clippedEnd)
    points.push({
      weekLabel: start.slice(5),
      start,
      rate: Math.round(rate * 100),
    })
  }
  return points
}

/**
 * Today's due/completed cards from already-loaded rows (useLiveQuery-friendly).
 */
export function todayStatusFromRows(
  habits: Habit[],
  logs: HabitLog[],
  today: string,
  /** Habits to list even when not due, such as a quota habit placed on today's plan after its quota was met. */
  alsoInclude: ReadonlySet<string> = new Set(),
): TodayHabitStatus[] {
  const active = habits
    .filter((habit) => !habit.archivedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id)))
  const result: TodayHabitStatus[] = []
  for (const habit of active) {
    if (habit.id == null) continue
    const own = logs.filter((row) => row.habitId === habit.id)
    const logsByDate = indexLogsByDate(own)
    const due = isDueOnDate(habit, today, logsByDate)
    const log = logsByDate.get(today)
    // Excused habits stay listed (so the excuse can be seen and taken back) but are not due.
    if (!due && !log?.completed && !log?.excused && !alsoInclude.has(habit.id)) continue
    result.push({
      habit,
      due,
      excused: log?.excused,
      setBy: log?.setBy,
      completed: Boolean(log?.completed),
      value: log?.value,
      previousValue: logsByDate.get(addDays(today, -1))?.value,
      streak: currentStreak(habit, own, today),
      best: longestStreak(habit, own, today),
      progress: todayProgress(habit, log),
      ...(isCheckinHabit(habit) ? { checkins: checkinProgress(habit, log) } : {}),
    })
  }
  return result
}

/** Dates from start to end inclusive, for heatmap cells. */
export function enumerateDays(start: string, end: string): string[] {
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) {
    days.push(day)
  }
  return days
}
