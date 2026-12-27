/**
 * Day verdict and safe-to-spend — pure functions, no database.
 */

import { categoryGroupOf, planForMonth } from '../features/finance/ledger'
import { daysInMonth } from '../shared/lib/money'
import type { BudgetMonth, Category } from '../features/finance/types'

import type { MissDetail, MissReason } from './missReasons'
import type { BucketReason, MissBucket, Unsaid } from './missBuckets'

export type { MissCause, MissDetail, MissReason } from './missReasons'

/** A day (or one habit's day) set aside on purpose: it neither counts for you nor against you. */
export type PauseKind = 'rest' | 'sick' | 'travel' | 'injury' | 'occasion'

/** In the order they are offered. */
export const PAUSE_KINDS: PauseKind[] = ['rest', 'travel', 'sick', 'injury', 'occasion']

export const PAUSE_LABEL: Record<PauseKind, string> = {
  rest: 'Rest',
  sick: 'Sick',
  travel: 'Vacation',
  injury: 'Injury',
  occasion: 'Festival or event',
}

export interface NonNegotiable {
  id: string
  text: string
  done?: boolean
}

export interface DayMiss {
  kind: 'habit' | 'non_negotiable'
  refId: string
  /**
   * The main reason's bucket (12 Dec 2026 on); 'unsaid' for a miss closed without a reason (22 Dec 2026
   * on, no detail); a cause or an older single-level reason for misses saved before.
   */
  reason: MissReason | MissBucket | Unsaid
  /** The exact reason under the cause. Required for new misses; absent on older ones. */
  detail?: MissDetail | BucketReason
  /** Optional one line. Stays on the owner's devices: never sent to the AI. */
  note?: string
  /**
   * Bucket misses only (12 Dec 2026 on): other reasons that also played a part, in the order tapped
   * (`reason` = bucket, `detail` = reason). The main reason (`reason`/`detail`) is what started it.
   */
  also?: Array<{ reason: string; detail?: string }>
  /** Set by the one-time "miss buckets v1" update: the cause and exact reason this miss had before it was moved to the bucket list. */
  prior?: { reason: string; detail?: string }
}

export type DayVerdict = 'won' | 'lost'

/** Free-text non-negotiables per day; habits sit outside this cap. */
export const MAX_NON_NEGOTIABLES = 5

export interface DayRecord {
  id?: string
  date: string
  planAt?: string
  nonNegotiables: NonNegotiable[]
  safeToSpendPaise: number
  reviewAt?: string
  misses: DayMiss[]
  verdict?: DayVerdict
  verdictReason?: string
  /** The whole day is paused: no verdict, and a won-day run carries on past it. */
  paused?: PauseKind
  /** Nothing was due that day: no verdict, and a won-day run carries on past it (like a pause). */
  unscored?: boolean
  /** The verdict this day had under the old rule, kept when the one-time rescore changed it (so it can be undone). */
  priorVerdict?: { verdict?: DayVerdict; reason?: string }
  sample?: boolean
}

export interface WeekReviewRow {
  id?: string
  kind: 'week' | 'month'
  periodKey: string
  completedAt: string
  adjustment?: 'add' | 'drop' | 'shrink' | 'reschedule' | 'skip'
  sample?: boolean
}

export function safeToSpendToday(args: {
  categories: Category[]
  budgetRows: BudgetMonth[]
  /** Month spend that counts on the daily line (see countsOnDailyLine). */
  monthExpensesPaise: number
  year: number
  monthIndex: number
  todayDate: number
}): { remainingPaise: number; daysLeft: number; perDayPaise: number; overspendPaise: number } {
  // Commitments (rent, EMIs, investing) are fixed bills: they are not part of the daily line.
  const byId = new Map(args.categories.filter((c) => c.id != null).map((c) => [c.id as string, c]))
  const totalBudget = args.categories.reduce((sum, category) => {
    if (category.id == null || categoryGroupOf(category.id, byId) === 'commitments') return sum
    return sum + planForMonth(category, args.year, args.monthIndex, args.budgetRows)
  }, 0)
  const remaining = totalBudget - args.monthExpensesPaise
  const dim = daysInMonth(args.year, args.monthIndex)
  const daysLeft = Math.max(1, dim - args.todayDate + 1)
  if (remaining <= 0) {
    return { remainingPaise: 0, daysLeft, perDayPaise: 0, overspendPaise: Math.abs(remaining) }
  }
  return {
    remainingPaise: remaining,
    daysLeft,
    perDayPaise: Math.floor(remaining / daysLeft),
    overspendPaise: 0,
  }
}

/**
 * The day's verdict, decided by habits alone: won when every habit the day
 * committed to (`habitsDue`: each daily or certain-days habit due that day,
 * and each times-per-week or -month habit placed on its plan; a habit set
 * aside as rest does not count) is done; lost when any is not. A day with
 * nothing due is not scored. The money line, written lines and whether the
 * evening review was done never decide it.
 */
export function stampVerdict(
  habitsDue: number,
  habitsDone: number,
): { verdict?: DayVerdict; reason?: string; unscored?: boolean } {
  if (habitsDue <= 0) return { unscored: true }
  return habitsDone >= habitsDue ? { verdict: 'won' } : { verdict: 'lost', reason: 'habit missed' }
}

function nextDate(iso: string, delta: number): string {
  // A missing part stays NaN, as before the types were tightened.
  const [y = NaN, m = NaN, d = NaN] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d + delta)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * Grace window: a finished day stays open for this many days after it, so
 * habits can be logged late (a busy day logged the next morning). While open,
 * a day that isn't complete is pending, not lost; it is won as soon as every
 * habit it committed to is logged done. Once the window closes, the day's
 * verdict is decided from whatever was logged.
 */
export const GRACE_DAYS = 4

/**
 * The hour after midnight when a finished day settles: its auto habits become final, and a day
 * whose grace window has ended is stamped. 1 AM.
 */
export const SETTLE_HOUR = 1

/** The evening review window: opens at the review hour and lasts this many hours (20:00–23:00). */
export const REVIEW_WINDOW_HOURS = 3

/** The moment a date settles: 1 AM local on the next day. */
export function settleInstant(date: string): Date {
  const [y = NaN, m = NaN, d = NaN] = date.split('-').map(Number)
  return new Date(y, m - 1, d + 1, SETTLE_HOUR, 0, 0, 0)
}

/** Whether a date has settled by `now`. */
export function isSettled(date: string, now: Date): boolean {
  return now.getTime() >= settleInstant(date).getTime()
}

/** Whether the evening review window is open at this hour (start hour up to, not including, +3). */
export function reviewWindowOpen(hour: number, startHour: number): boolean {
  return hour >= startHour && hour < startHour + REVIEW_WINDOW_HOURS
}

/** The oldest finished day still open on `today`. */
export function oldestOpenDate(today: string): string {
  return nextDate(today, -GRACE_DAYS)
}

/** A finished day still inside its grace window. */
export function isInGrace(date: string, today: string): boolean {
  return date < today && date >= oldestOpenDate(today)
}

/** Habits can be logged for today and for any day still in grace. */
export function canLogDate(date: string, today: string): boolean {
  return date === today || isInGrace(date, today)
}

/** A day in grace that has no verdict yet (and isn't paused or unscored): still to be finished. */
export function isPendingDay(
  row: Pick<DayRecord, 'verdict' | 'paused' | 'unscored'> | undefined,
  date: string,
  today: string,
): boolean {
  return isInGrace(date, today) && !row?.verdict && !row?.paused && !row?.unscored
}

/** The verdict reason when an auto habit settled short of its goal at 1 AM. */
export const AUTO_MISSED_REASON = 'auto habit missed'

/** A day's habit count, plus where its unfinished auto habits stand. */
export interface DayScore {
  due: number
  done: number
  /** Auto habits not done that settled as missed (1 AM next morning). */
  autoMissed?: number
  /** Auto habits not done that are still waiting on data. */
  autoWaiting?: number
}

/**
 * What a day's verdict becomes after its habits change (a late log, a day set
 * aside, a review, an auto habit settling). Won as soon as everything counted
 * is done. Short of that:
 * - an auto habit that settled as missed at 1 AM loses the day at once (nothing can win it now);
 * - a reviewed day is lost, unless all that is left is auto habits still waiting on data;
 * - a day never reviewed stays pending while in grace, so a day still being logged never breaks a run.
 * Returns null for a paused day, which has no verdict.
 */
export function rescoredVerdict(
  day: Pick<DayRecord, 'paused' | 'reviewAt'> | undefined,
  score: DayScore,
): Pick<DayRecord, 'verdict' | 'verdictReason' | 'unscored'> | null {
  if (day?.paused) return null
  const stamped = stampVerdict(score.due, score.done)
  if (stamped.unscored) return { verdict: undefined, verdictReason: undefined, unscored: true }
  if (stamped.verdict === 'won')
    return { verdict: 'won', verdictReason: undefined, unscored: undefined }
  if ((score.autoMissed ?? 0) > 0)
    return { verdict: 'lost', verdictReason: AUTO_MISSED_REASON, unscored: undefined }
  const onlyWaiting = score.done + (score.autoWaiting ?? 0) >= score.due
  if (day?.reviewAt && !onlyWaiting)
    return { verdict: 'lost', verdictReason: stamped.reason, unscored: undefined }
  return { verdict: undefined, verdictReason: undefined, unscored: undefined }
}

/**
 * Consecutive won days ending today, or ending yesterday while today has no
 * verdict yet. Paused and unscored (nothing due) days are stepped over: they
 * neither add to the run nor end it. So are days still pending in grace:
 * the run is on hold until they are logged. A lost day, or a finished day
 * with no verdict outside grace, ends the run.
 */
export function wonRun(
  days: Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>[],
  today: string,
): number {
  const byDate = new Map(days.map((row) => [row.date, row]))
  const todayRow = byDate.get(today)
  let cursor =
    todayRow?.verdict || todayRow?.paused || todayRow?.unscored ? today : nextDate(today, -1)
  let run = 0
  for (;;) {
    const row = byDate.get(cursor)
    if (row?.paused || row?.unscored || isPendingDay(row, cursor, today)) {
      cursor = nextDate(cursor, -1)
      continue
    }
    if (row?.verdict !== 'won') break
    run += 1
    cursor = nextDate(cursor, -1)
  }
  return run
}

/** Dates in grace still pending, oldest first (no verdict, not paused, not unscored). */
export function pendingDates(
  days: Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>[],
  today: string,
): string[] {
  const byDate = new Map(days.map((row) => [row.date, row]))
  const dates: string[] = []
  for (let date = oldestOpenDate(today); date < today; date = nextDate(date, 1)) {
    if (isPendingDay(byDate.get(date), date, today)) dates.push(date)
  }
  return dates
}

/**
 * Longest run of consecutive won days among the given days; paused and
 * unscored days are stepped over. Given `today`, so are days still pending
 * in grace, as the current run does, so the best is never below it.
 */
export function bestWonRun(
  days: Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>[],
  today?: string,
): number {
  const counted = days.filter((row) => row.verdict === 'won' || row.paused || row.unscored)
  if (counted.length === 0) return 0
  const all = new Map(days.map((row) => [row.date, row]))
  const byDate = new Map(counted.map((row) => [row.date, row]))
  const dates = [...byDate.keys()].sort()
  let best = 0
  let run = 0
  // counted is non-empty, so dates is too.
  const first = dates[0]!
  const last = dates[dates.length - 1]!
  for (let date = first; date <= last; date = nextDate(date, 1)) {
    const row = byDate.get(date)
    if (row?.paused || row?.unscored) continue
    if (today && isPendingDay(all.get(date), date, today)) continue
    run = row?.verdict === 'won' ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}
