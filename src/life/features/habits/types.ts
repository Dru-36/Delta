/**
 * Habit data shapes
 * -----------------
 * A habit is a repeating action you want to keep. Logs are one row per habit
 * per calendar day. Dates are stored as text (YYYY-MM-DD or ISO timestamps)
 * so they match the finance module and do not shift across time zones.
 */

/** How you tick the habit off for a day. */
import type { PauseKind } from '../../data/dayRules'
import type { HabitReasonSet } from '../../data/missReasons'
import type { CheckinProgress } from './checkins'

export type HabitType = 'boolean' | 'quantity' | 'timer' | 'checkins'

/** One moment of a check-in habit's day, such as Breakfast at 08:30. */
export interface HabitCheckin {
  /** Stable for the habit's life; logs and plan blocks point at it. */
  id: string
  label: string
  /** HH:mm on a 15-minute step: where it sits on the plan by default. */
  time: string
}

/** How one check-in went that day. Absent means not logged yet. */
export type CheckinState = 'done' | 'missed'

/** Where a habit can tick itself from. */
export type AutoSource = 'workout' | 'sleep' | 'steps' | 'protein' | 'phone_times' | 'no_spend'

/** One source a habit ticks from. The parameter that applies depends on the source. */
export interface HabitAutoPart {
  source: AutoSource
  /** sleep: hours asleep needed (default 7). */
  hours?: number
  /** steps, protein: the number needed; unset means the profile's goal. */
  goal?: number
  /** phone_times: no phone before this time, HH:mm (default 08:30). Named when it meant "up by". */
  upBy?: string
  /** phone_times: last use by this time that night, HH:mm; before noon means after midnight (default 23:00). */
  downBy?: string
  /** no_spend: the money categories that must stay free of expenses. */
  categoryIds?: string[]
}

/**
 * A habit that ticks itself from data: the first source, plus `and` for more sources that must all
 * be met too (19 Dec 2026, e.g. a workout and 7,500 steps). Use autoParts() to read every source.
 */
export interface HabitAuto extends HabitAutoPart {
  and?: HabitAutoPart[]
}

/** Every source of a habit's auto rule, first one first. */
export function autoParts(auto: HabitAuto | undefined | null): HabitAutoPart[] {
  if (!auto) return []
  const { and, ...first } = auto
  return [first, ...(and ?? [])]
}

/** Who set a habit's day: the data (`auto`) or a tap (`user`), which data never overrides. */
export type LogSetBy = 'auto' | 'user'

/** How often the habit is expected. */
export type HabitFrequencyType = 'daily' | 'specific_days' | 'times_per_week' | 'times_per_month'

/**
 * Repeat rule. `days` uses 0 = Sunday … 6 = Saturday.
 * `count` is used for weekly/monthly quotas.
 */
export interface HabitFrequency {
  type: HabitFrequencyType
  days?: number[]
  count?: number
}

/** One repeating habit. Soft-archive with archivedAt; logs stay forever. */
export interface Habit {
  id?: string
  name: string
  description?: string
  icon?: string
  color?: string
  type: HabitType
  targetValue?: number
  unit?: string
  frequency: HabitFrequency
  goalId?: string | null
  /** "I am someone who …" shown in the morning brief. */
  identity?: string
  /** Check-in habits only: 1–6 check-ins in time order. */
  checkins?: HabitCheckin[]
  /** Check-in habits only: done check-ins needed to complete the day (default: all). */
  requiredCheckins?: number
  /** Which set of its own miss reasons it offers first (missReasons.ts). Unset: shared reasons only. */
  missReasons?: HabitReasonSet
  /**
   * Private: kept out of Ask Arc's AI entirely. Its name, misses and reasons are never sent to Gemini;
   * questions about it are answered on the device, and its misses take no note.
   */
  private?: boolean
  /** Ticks itself from data; unset is manual. */
  auto?: HabitAuto
  sortOrder: number
  createdAt: string
  archivedAt?: string
  sample?: boolean
}

/** One day's check-in. Unique per habit + date. */
export interface HabitLog {
  id?: string
  habitId: string
  date: string
  completed: boolean
  /** Set aside on purpose (rest, sick, travel): not due that day, so streaks and rates skip it. */
  excused?: PauseKind
  /**
   * Marked missed on purpose (the evening review, or Missed on a past day): the day counts as missed at once,
   * so the streak resets to 0 even while the day is still in grace. Cleared when the day is done or set aside.
   */
  missed?: boolean
  /** Quantity/timer: the amount. Check-in habits: how many check-ins are done. */
  value?: number
  /** Check-in habits only: check-in id → done or missed. Unlogged ones are absent. */
  checkins?: Record<string, CheckinState>
  note?: string
  /** Who set this day. Unset on logs from before auto ticks. */
  setBy?: LogSetBy
  loggedAt: string
  sample?: boolean
}

/** Fields the user fills when creating or editing a habit. */
export interface HabitInput {
  name: string
  description?: string
  icon?: string
  color?: string
  type: HabitType
  targetValue?: number
  unit?: string
  frequency: HabitFrequency
  goalId?: string | null
  identity?: string
  /** Check-in habits only. */
  checkins?: HabitCheckin[]
  requiredCheckins?: number
  /** Own miss reasons shown first; unset means shared reasons only. */
  missReasons?: HabitReasonSet
  /** Kept out of Ask Arc's AI; its misses take no note. */
  private?: boolean
  /** Ticks itself from data; unset is manual. */
  auto?: HabitAuto
}

/** A habit that is expected today, plus whether it is already done. */
export interface TodayHabitStatus {
  habit: Habit
  due: boolean
  completed: boolean
  value?: number
  /** Set aside today (rest, sick, travel): shown, but not due. */
  excused?: PauseKind
  /** Yesterday's logged amount, for quantity and timer habits. */
  previousValue?: number
  /** Who set today's tick, so the row can say "set by you". */
  setBy?: LogSetBy
  streak: number
  /** Longest streak ever, including today. */
  best: number
  progress: number
  /** Check-in habits only: the day's check-ins and where they stand (no Now / Next). */
  checkins?: CheckinProgress
}

export type CompletionPeriod = 'week' | 'month' | 'all'

export interface WeeklyTrendPoint {
  weekLabel: string
  start: string
  rate: number
}
