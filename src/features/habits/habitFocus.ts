/**
 * The Habits tab's focus cards and a habit's detail sheet, as pure functions: the current and best
 * streak, every run so far, the last 30 days, the 16-week heatmap and the next milestone. Due days,
 * set-aside days and days still in grace follow the same rules as the streak (habitMetrics.ts).
 */
import {
  addDays,
  currentStreak,
  habitStartDate,
  indexLogsByDate,
  isDueOnDate,
  isHeldDay,
  STREAK_MILESTONES,
} from '../../life/features/habits/habitMetrics'
import type { Habit, HabitLog } from '../../life/features/habits/types'
import { parseISODate } from '../../life/shared/lib/money'
import type { MedalDays } from '../../themes/types'
import { dotOn } from './habitView'

/** The window behind "X of 30 days" and the card's ring. */
export const FOCUS_DAYS = 30
/** Weeks in the detail heatmap. */
export const HEAT_WEEKS = 16
/** Runs drawn in "Every streak you've had". */
export const RUNS_SHOWN = 14

const own = (habit: Habit, logs: HabitLog[]) => logs.filter((l) => l.habitId === habit.id)

/**
 * Every run of done due days, oldest first. Days not due (or set aside) are stepped over; a day still
 * in grace and not logged, and today while it is open, neither count nor break. The last entry is the
 * current streak when it is above 0, so it always equals currentStreak, and the largest equals
 * longestStreak.
 */
export function streakRuns(habit: Habit, logs: HabitLog[], today: string): number[] {
  const byDate = indexLogsByDate(own(habit, logs))
  const runs: number[] = []
  let run = 0
  for (let day = habitStartDate(habit); day <= today; day = addDays(day, 1)) {
    const done = Boolean(byDate.get(day)?.completed)
    if (!isDueOnDate(habit, day, byDate)) continue
    if (!done && (day === today || isHeldDay(habit, byDate, day, today))) continue
    if (done) {
      run += 1
    } else if (run > 0) {
      runs.push(run)
      run = 0
    }
  }
  if (run > 0) runs.push(run)
  return runs
}

export interface HabitStats {
  streak: number
  best: number
  /** The streak is above 0 and at least the best: drawn in the record colour. */
  isBest: boolean
  /** Days done in the last 30, today included. */
  last30: number
  /** The last 30 days done, 0 to 1, for the ring. */
  ring: number
  /** Every run, oldest first; the last is the current streak when it is above 0. */
  runs: number[]
}

/** A card's numbers. */
export function habitStats(habit: Habit, logs: HabitLog[], today: string): HabitStats {
  const mine = own(habit, logs)
  const runs = streakRuns(habit, mine, today)
  const streak = currentStreak(habit, mine, today)
  const best = runs.reduce((m, r) => Math.max(m, r), 0)
  const from = addDays(today, -(FOCUS_DAYS - 1))
  const last30 = new Set(
    mine.filter((l) => l.completed && l.date >= from && l.date <= today).map((l) => l.date),
  ).size
  return {
    streak,
    best,
    isBest: streak > 0 && streak >= best,
    last30,
    ring: last30 / FOCUS_DAYS,
    runs,
  }
}

/** One bar of "Every streak you've had". */
export interface RunBar {
  length: number
  /** Height as a share of the tallest bar shown, 0 to 100. */
  pct: number
  current: boolean
  best: boolean
}

/** The last 14 runs as bars, oldest first. The current run is the last when the streak is above 0. */
export function runBars(runs: number[], streak: number, n = RUNS_SHOWN): RunBar[] {
  const shown = runs.slice(-n)
  const max = shown.reduce((m, r) => Math.max(m, r), 0)
  const best = runs.reduce((m, r) => Math.max(m, r), 0)
  // The most recent run of the best length is the one marked.
  const bestAt = shown.lastIndexOf(best)
  return shown.map((length, i) => ({
    length,
    pct: max === 0 ? 0 : Math.round((length / max) * 100),
    current: streak > 0 && i === shown.length - 1,
    best: i === bestAt,
  }))
}

/** A heatmap square: done, missed, paused (a day off), not due (or before the habit), open, or to come. */
export type HeatState = 'done' | 'missed' | 'paused' | 'off' | 'open' | 'future'

export interface HeatCell {
  date: string
  state: HeatState
  today: boolean
}

export interface Heatmap {
  /** 16 columns, oldest first; each holds Monday to Sunday. */
  weeks: HeatCell[][]
  /** A month's short name over the column holding its 1st, else null. */
  months: (string | null)[]
  /** Due days done, 0 to 100, over the days decided (open days left out); null with none. */
  pct: number | null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Monday of the week holding `date`. */
export function mondayOf(date: string): string {
  const back = (parseISODate(date).getDay() + 6) % 7
  return addDays(date, -back)
}

/** A date's square: the Habits tab's day rule (dotOn), and nothing for days still to come. */
function heatState(
  habit: Habit,
  byDate: Map<string, HabitLog>,
  date: string,
  today: string,
): HeatState {
  if (date > today) return 'future'
  const log = byDate.get(date)
  if (log?.excused && !log.completed) return 'paused'
  return dotOn(habit, byDate, date, today)
}

/** The last 16 weeks, Monday-first columns ending with this week. */
export function heatmap(
  habit: Habit,
  logs: HabitLog[],
  today: string,
  weeks = HEAT_WEEKS,
): Heatmap {
  const byDate = indexLogsByDate(own(habit, logs))
  const start = addDays(mondayOf(today), -7 * (weeks - 1))
  let done = 0
  let missed = 0
  const cols: HeatCell[][] = []
  const months: (string | null)[] = []
  for (let w = 0; w < weeks; w += 1) {
    const col: HeatCell[] = []
    let month: string | null = null
    for (let d = 0; d < 7; d += 1) {
      const date = addDays(start, w * 7 + d)
      const state = heatState(habit, byDate, date, today)
      if (state === 'done') done += 1
      if (state === 'missed') missed += 1
      if (date.endsWith('-01')) month = MONTHS[Number(date.slice(5, 7)) - 1] ?? null
      col.push({ date, state, today: date === today })
    }
    cols.push(col)
    months.push(month)
  }
  const decided = done + missed
  return {
    weeks: cols,
    months,
    pct: decided === 0 ? null : Math.round((done / decided) * 100),
  }
}

export interface MilestoneView {
  marks: { at: number; reached: boolean; next: boolean }[]
  /** The next milestone; null once the last is reached. */
  next: number | null
  /** How far the track is filled, 0 to 1, with the marks evenly spaced. */
  fill: number
  /** "6 more days to reach 7.", or how to start again at 0. */
  line: string
}

/** The milestone track (7, 21, 30, 66, 100) for a streak. */
export function milestoneView(
  streak: number,
  best: number,
  marks: readonly number[] = STREAK_MILESTONES,
): MilestoneView {
  const nextIndex = marks.findIndex((m) => m > streak)
  const next = nextIndex < 0 ? null : (marks[nextIndex] ?? null)
  let fill = 1
  if (next !== null) {
    if (nextIndex === 0) fill = 0
    else {
      const prev = marks[nextIndex - 1] ?? 0
      fill = (nextIndex - 1 + (streak - prev) / (next - prev)) / (marks.length - 1)
    }
  }
  const left = next === null ? 0 : next - streak
  const line =
    streak === 0
      ? `Tick it today to start a new run. Your best is ${best}.`
      : next === null
        ? `Every milestone reached. Your best is ${Math.max(best, streak)}.`
        : `${left} more ${left === 1 ? 'day' : 'days'} to reach ${next}.`
  return {
    marks: marks.map((at) => ({ at, reached: streak >= at, next: at === next })),
    next,
    fill,
    line,
  }
}

export interface Medal {
  at: MedalDays
  /** The best streak has reached it, whatever the streak is now. */
  earned: boolean
  /** Days the current streak still needs to reach it; 0 once earned. */
  toGo: number
}

/** A habit's streak medals, from its history: the best streak earns, the current one counts down. */
export function medals(streak: number, best: number): Medal[] {
  return (STREAK_MILESTONES as readonly MedalDays[]).map((at) => {
    const earned = Math.max(best, streak) >= at
    return { at, earned, toGo: earned ? 0 : at - streak }
  })
}

/** "day streak · personal best", "day streak · a new run starts today", or the unit alone. */
export function streakFooter(unit: string, streak: number, isBest: boolean): string {
  if (isBest) return `${unit} · personal best`
  if (streak === 0) return `${unit} · a new run starts today`
  return unit
}

/** The streak as the look writes it: "6", or "6*" in the Chase (never "0*"). */
export function streakFigure(streak: number, mark: string): string {
  return streak > 0 ? `${streak}${mark}` : String(streak)
}

/** The index of the card most in view, from the row's scroll position. */
export function activeCard(scrollLeft: number, cardWidth: number, gap: number, count: number) {
  if (count <= 0 || cardWidth <= 0) return 0
  const i = Math.round(scrollLeft / (cardWidth + gap))
  return Math.min(Math.max(i, 0), count - 1)
}
