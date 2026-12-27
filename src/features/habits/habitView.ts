/**
 * What the Habits tab and Today's verdict band say, as pure functions: a habit's rule line, the band's
 * headline for each state of the day, the won-days grid's cell states and a habit's last-days dots.
 */
import {
  isInGrace,
  PAUSE_LABEL,
  REVIEW_WINDOW_HOURS,
  type DayRecord,
  type PauseKind,
} from '../../life/data/dayRules'
import { checkinProgress, isCheckinHabit } from '../../life/features/habits/checkins'
import { addDays, indexLogsByDate, isDueOnDate } from '../../life/features/habits/habitMetrics'
import {
  autoParts,
  type AutoSource,
  type Habit,
  type HabitFrequency,
  type HabitLog,
  type LogSetBy,
  type TodayHabitStatus,
} from '../../life/features/habits/types'
import type { DayState } from '../../life/services/queries'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

/** "Every day", "Mon, Wed, Fri", "5 times a week", "Once a month". */
export function frequencyText(f: HabitFrequency): string {
  if (f.type === 'daily') return 'Every day'
  if (f.type === 'specific_days') {
    const days = [...(f.days ?? [])].sort((a, b) => a - b)
    if (days.length === 0) return 'No days chosen'
    if (days.length === 7) return 'Every day'
    // Monday first reads the way a week does.
    const monFirst = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    return monFirst.map((d) => WEEKDAYS[d]).join(', ')
  }
  const n = Math.max(f.count ?? 1, 1)
  const label = times(n)
  const text = `${label} a ${f.type === 'times_per_week' ? 'week' : 'month'}`
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** What counts as done: "8 glasses", "30 minutes", "3 check-ins" or nothing for a plain tick. */
export function targetText(
  habit: Pick<Habit, 'type' | 'targetValue' | 'unit' | 'checkins'>,
): string {
  if (habit.type === 'checkins') {
    const n = habit.checkins?.length ?? 0
    return `${n} check-in${n === 1 ? '' : 's'}`
  }
  if (habit.type === 'boolean' || !habit.targetValue) return ''
  return [habit.targetValue, habit.unit].filter(Boolean).join(' ')
}

const SOURCE_TEXT: Record<AutoSource, string> = {
  workout: 'from workout',
  sleep: 'from Fitbit',
  steps: 'from Fitbit',
  protein: 'from food log',
  phone_times: 'from phone',
  no_spend: 'from money',
}

/** Where a self-ticking habit gets its tick, or "set by you" once a tap has decided the day. */
export function sourceText(habit: Pick<Habit, 'auto'>, setBy?: LogSetBy): string {
  if (!habit.auto) return ''
  if (setBy === 'user') return 'set by you'
  // Several sources: "from workout + Fitbit" (each place named once).
  const names = [...new Set(autoParts(habit.auto).map((p) => SOURCE_TEXT[p.source].slice(5)))]
  return `from ${names.join(' + ')}`
}

/**
 * The line under a habit's name: target, how often, then where it ticks from. Pass the day's `setBy`
 * to say "set by you" when a tap overrode the data.
 */
export function ruleLine(habit: Habit, setBy?: LogSetBy): string {
  return [targetText(habit), frequencyText(habit.frequency), sourceText(habit, setBy)]
    .filter(Boolean)
    .join(' · ')
}

/** "3 of 8 glasses" for amounts, "2 of 3" for check-ins, "To do" for a tick. */
export function toGoText(s: TodayHabitStatus): string {
  const { habit } = s
  if (isCheckinHabit(habit)) {
    const p = s.checkins ?? checkinProgress(habit, undefined)
    return `${p.done} of ${p.required}`
  }
  if (habit.type === 'boolean' || !habit.targetValue) return 'To do'
  const unit = habit.unit ? ` ${habit.unit}` : ''
  return `${s.value ?? 0} of ${habit.targetValue}${unit}`
}

export type BandTone = 'win' | 'warn' | 'rest'

export interface BandView {
  tone: BandTone
  headline: string
  sub: string
  /** Whether the open habits and the Pause action make sense under it. */
  open: boolean
}

/** The verdict band's words for a day. `run` is the current won-day run. */
export function bandView(args: {
  state: DayState
  due: number
  done: number
  paused?: PauseKind
  run: number
}): BandView {
  const { state, due, done, paused, run } = args
  const left = due - done
  switch (state) {
    case 'won':
      return {
        tone: 'win',
        headline: run > 0 ? `Day won · run ${run}` : 'Day won',
        sub: 'Everything due is done.',
        open: false,
      }
    case 'lost':
      return {
        tone: 'warn',
        headline: 'Day lost',
        sub: `${done} of ${due} done.`,
        open: false,
      }
    case 'paused':
      return {
        tone: 'rest',
        headline: paused ? `Paused · ${PAUSE_LABEL[paused]}` : 'Paused',
        sub: run > 0 ? `Not scored. Run ${run} carries on.` : 'Not scored.',
        open: false,
      }
    case 'unscored':
      return {
        tone: 'rest',
        headline: 'Nothing due',
        sub: 'Not scored. Your run carries on.',
        open: false,
      }
    case 'pending':
      return {
        tone: 'win',
        headline: done > 0 ? 'On track to win' : 'Day open',
        sub: left === 1 ? 'One to go before midnight.' : `${left} to go before midnight.`,
        open: true,
      }
  }
}

/** What pauses a day's habits: the count, and the reason (a day off's, else the first one set aside). */
export interface OnHold {
  count: number
  kind?: PauseKind
}

/** A day with nothing due because a day off paused it all reads as paused, as "Pause today" does. */
export function shownState(state: DayState, hold: OnHold): DayState {
  return state === 'unscored' && hold.count > 0 ? 'paused' : state
}

/** " · 4 paused", for the end of a day card's line while the day is open. */
export const holdText = (hold: OnHold): string => (hold.count > 0 ? ` · ${hold.count}\u00a0paused` : '')

/** "Review opens at 20:00", "Review open till 23:00" in the window, "Review closed at 23:00" after. */
export function reviewLine(hour: number | undefined, now: number = new Date().getHours()): string {
  const start = hour ?? 20
  const end = start + REVIEW_WINDOW_HOURS
  const hh = (h: number) => `${String(h % 24).padStart(2, '0')}:00`
  if (now < start) return `Review opens at ${hh(start)}`
  if (now < end) return `Review open till ${hh(end)}`
  return `Review closed at ${hh(end)}`
}

export type DayCell = 'won' | 'lost' | 'paused' | 'pending' | 'none'

/** A date's square in the won-days grid. */
export function dayCell(record: DayRecord | undefined, date: string, today: string): DayCell {
  if (record?.paused) return 'paused'
  if (record?.verdict === 'won') return 'won'
  if (record?.verdict === 'lost') return 'lost'
  if (record?.unscored) return 'none'
  if (date === today || isInGrace(date, today)) return record ? 'pending' : 'none'
  return 'none'
}

/** The last `n` dates ending at `today`, oldest first. */
export function lastDates(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))
}

export type Dot = 'done' | 'missed' | 'off' | 'open'

/**
 * One day's dot: done, missed (due, not done, and closed or marked), off (not due or set aside) or
 * open (today or still in grace and not done, so it can still be logged). `own` is the habit's logs
 * by date. The habit page's heatmap uses the same rule.
 */
export function dotOn(habit: Habit, own: Map<string, HabitLog>, date: string, today: string): Dot {
  const log = own.get(date)
  if (log?.completed) return 'done'
  if (!isDueOnDate(habit, date, own)) return 'off'
  if (log?.missed) return 'missed'
  return date === today || isInGrace(date, today) ? 'open' : 'missed'
}

/** A habit's last `n` days as dots (see dotOn). */
export function habitDots(habit: Habit, logs: HabitLog[], today: string, n = 14): Dot[] {
  const own = indexLogsByDate(logs.filter((l) => l.habitId === habit.id))
  return lastDates(today, n).map((date) => dotOn(habit, own, date, today))
}
