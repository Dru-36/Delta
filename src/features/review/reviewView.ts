/**
 * The evening review as pure functions: whether a date can be reviewed now, which habits need a
 * decision, whether every decision is made and what the verdict stamp says.
 */
import {
  canLogDate,
  GRACE_DAYS,
  REVIEW_WINDOW_HOURS,
  type PauseKind,
} from '../../life/data/dayRules'
import {
  autoParts,
  type AutoSource,
  type Habit,
  type HabitAutoPart,
  type TodayHabitStatus,
} from '../../life/features/habits/types'
import {
  partMet,
  type AutoGoals,
  type AutoState,
  type DayFacts,
} from '../../life/services/autoFacts'
import { clockText, phoneLimits } from '../../life/services/phoneTimes'
import { formatShortDate, shiftISODate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'

/** What the owner decided about one habit that was due and not done. */
export type Mark = { kind: 'done' } | { kind: 'missed' } | { kind: 'rest'; pause: PauseKind }

export type ReviewGate = 'open' | 'too-early' | 'closed'

/**
 * Today can be reviewed from the review hour on; a finished day while it is still in grace; anything
 * else is closed (a future day, or a day past its grace window).
 */
export function reviewGate(
  date: string,
  today: string,
  hour: number,
  startHour: number,
): ReviewGate {
  if (!canLogDate(date, today)) return 'closed'
  if (date === today && hour < startHour) return 'too-early'
  return 'open'
}

/** Habits due that day and not yet done or set aside: the ones the review asks about. */
export function reviewRows(statuses: TodayHabitStatus[]): TodayHabitStatus[] {
  return statuses.filter((s) => s.due && !s.completed && !s.excused)
}

/**
 * Every row decided: done, missed or set aside. Rows in `waiting` count as decided while no mark is
 * on them (they stay on Wait). A reason for a miss is optional (22 Dec 2026).
 */
export function reviewComplete(
  rows: TodayHabitStatus[],
  marks: Record<string, Mark>,
  waiting: ReadonlySet<string> = new Set(),
): boolean {
  return undecidedCount(rows, marks, waiting) === 0
}

/** How many rows are still undecided, for the Close button's hint. */
export function undecidedCount(
  rows: TodayHabitStatus[],
  marks: Record<string, Mark>,
  waiting: ReadonlySet<string> = new Set(),
): number {
  return rows.filter((row) => {
    const id = row.habit.id!
    return !marks[id] && !waiting.has(id)
  }).length
}

/** A habit that takes an amount: a quantity (or timer) habit with a target. */
export function isAmountHabit(habit: Habit): boolean {
  return habit.type !== 'boolean' && habit.type !== 'checkins' && Boolean(habit.targetValue)
}

/** The stepper's step for an amount habit: halves for small targets (3 L), whole numbers, then tens. */
export function amountStep(target: number): number {
  if (target >= 1000) return 100
  if (target >= 100) return 10
  if (Number.isInteger(target) && target >= 5) return 1
  return 0.5
}

/** One stepper press, kept at zero or above and free of float noise. */
export function stepAmount(value: number, direction: 1 | -1, target: number): number {
  const next = value + direction * amountStep(target)
  return Math.max(0, Math.round(next * 100) / 100)
}

/**
 * The marks the close acts on: what was tapped, plus, for an amount habit with no tap, Done once the
 * entered amount reaches its target.
 */
export function effectiveMarks(
  rows: TodayHabitStatus[],
  marks: Record<string, Mark>,
  amounts: Record<string, number>,
): Record<string, Mark> {
  const out = { ...marks }
  for (const row of rows) {
    const id = row.habit.id!
    const target = row.habit.targetValue
    if (out[id] || !isAmountHabit(row.habit) || !target) continue
    if ((amounts[id] ?? 0) >= target) out[id] = { kind: 'done' }
  }
  return out
}

/** The review's rows in the four groups (Done is read-only). Open state comes from habitScore. */
export interface ReviewGroups {
  needs: TodayHabitStatus[]
  waiting: TodayHabitStatus[]
  settled: TodayHabitStatus[]
  done: TodayHabitStatus[]
  /** On hold that day: nothing to decide, though one done anyway can be counted. */
  paused: TodayHabitStatus[]
}

export function reviewGroups(
  statuses: TodayHabitStatus[],
  open: ReadonlyMap<string, AutoState | 'manual'>,
): ReviewGroups {
  const groups: ReviewGroups = { needs: [], waiting: [], settled: [], done: [], paused: [] }
  for (const s of statuses) {
    const id = s.habit.id!
    if (s.completed && !s.excused) {
      groups.done.push(s)
      continue
    }
    if (s.excused) {
      groups.paused.push(s)
      continue
    }
    const state = open.get(id)
    if (state === 'manual') groups.needs.push(s)
    else if (state === 'waiting' || state === 'met') groups.waiting.push(s)
    else if (state === 'missed') groups.settled.push(s)
  }
  return groups
}

/** "You trained today: 48 min": on a habit about training, paused that day. */
export function trainedLine(minutes: number, date: string, today: string): string {
  const day = date === today ? 'today' : 'that day'
  return `You trained ${day}: ${minutes} min`
}

/** "A, B and C are paused too." The other habits on hold, in one line. */
export function alsoPausedLine(names: string[], others: boolean): string {
  const list =
    names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  return `${list} ${names.length === 1 ? 'is' : 'are'} paused${others ? ' too' : ''}.`
}

/** Waiting rows still left on Wait (no mark): what the day stays pending on. */
export function waitingLeft(waiting: TodayHabitStatus[], marks: Record<string, Mark>): number {
  return waiting.filter((row) => !marks[row.habit.id!]).length
}

/** Settled-missed rows the owner did not set aside: they lose the day. */
export function settledLeft(settled: TodayHabitStatus[], marks: Record<string, Mark>): number {
  return settled.filter((row) => marks[row.habit.id!]?.kind !== 'rest').length
}

/** The Close button's label. */
export function closeLabel(left: number, waiting: number): string {
  if (left > 0) return `${left} to decide`
  return waiting > 0 ? `Close the day · ${waiting} waiting` : 'Close the day'
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "Open till 23:00 · 2h 30m left" while the window is open, or when it has closed. */
export function windowLine(now: Date, startHour: number): string {
  const end = startHour + REVIEW_WINDOW_HOURS
  const endLabel = `${pad(end % 24)}:00`
  const minutes = end * 60 - (now.getHours() * 60 + now.getMinutes())
  if (minutes <= 0) return `Window closed at ${endLabel}`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `Open till ${endLabel} · ${h > 0 ? `${h}h ` : ''}${m}m left`
}

/** "Tuesday 12 January": the review's eyebrow. */
export function longDayLabel(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number)
  const at = new Date(y, m - 1, d)
  const weekdayName = at.toLocaleDateString('en-GB', { weekday: 'long' })
  const month = at.toLocaleDateString('en-GB', { month: 'long' })
  return `${weekdayName} ${d} ${month}`
}

/**
 * The line under "Close the day": "2 of 4 done · open till 23:00" tonight, "… · window closed at
 * 23:00" after it, and "… · closes Wed night" for an earlier day.
 */
export function reviewSubLine(args: {
  done: number
  due: number
  date: string
  today: string
  now: Date
  startHour: number
}): string {
  const head = `${args.done} of ${args.due} done`
  if (args.date !== args.today) return `${head} · closes ${lastDayLabel(args.date)} night`
  const end = args.startHour + REVIEW_WINDOW_HOURS
  const endLabel = `${pad(end % 24)}:00`
  const minutes = end * 60 - (args.now.getHours() * 60 + args.now.getMinutes())
  return minutes <= 0 ? `${head} · window closed at ${endLabel}` : `${head} · open till ${endLabel}`
}

/** The weekday a date's grace window ends: "Closes Wed night". */
export function closesLine(date: string): string {
  return `Closes ${weekday(shiftISODate(date, GRACE_DAYS))} night`
}

/** The weekday of a date's last day to finish: "Wed". */
export function lastDayLabel(date: string): string {
  return weekday(shiftISODate(date, GRACE_DAYS))
}

/** "Sat" for a date. */
export function weekday(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short' })
}

/** "Sat 19 Dec". */
export function dayLabel(date: string): string {
  return `${weekday(date)} ${formatShortDate(date)}`
}

const num = (n: number) => Math.round(n).toLocaleString('en-GB')

/** "7 h 22 m" from minutes asleep. */
export function sleepText(minutes: number): string {
  return `${Math.floor(minutes / 60)} h ${pad(Math.round(minutes % 60))} m`
}

export interface LiveValue {
  /** "6,240" and "8,000": the value now and the goal, as text. */
  value: string
  goal: string
  /** 0 to 1. */
  ratio: number
  /** "1,760 to go", or "Goal reached". */
  toGo: string
}

/** The live value against the goal for one source: steps, sleep or protein; null otherwise. */
export function livePart(auto: HabitAutoPart, facts: DayFacts, goals: AutoGoals): LiveValue | null {
  if (auto.source === 'steps') {
    if (facts.steps === null) return null
    const goal = auto.goal ?? goals.stepsGoal
    const left = goal - facts.steps
    return {
      value: num(facts.steps),
      goal: num(goal),
      ratio: Math.min(1, facts.steps / goal),
      toGo: left > 0 ? `${num(left)} to go` : 'Goal reached',
    }
  }
  if (auto.source === 'sleep') {
    if (facts.asleepMinutes === null) return null
    const goal = (auto.hours ?? 7) * 60
    const left = goal - facts.asleepMinutes
    return {
      value: sleepText(facts.asleepMinutes),
      goal: sleepText(goal),
      ratio: Math.min(1, facts.asleepMinutes / goal),
      toGo: left > 0 ? `${sleepText(left)} to go` : 'Goal reached',
    }
  }
  if (auto.source === 'protein') {
    const goal = auto.goal ?? goals.proteinGoal
    if (facts.proteinG === null || !goal) return null
    const left = goal - facts.proteinG
    return {
      value: `${num(facts.proteinG)} g`,
      goal: `${num(goal)} g`,
      ratio: Math.min(1, facts.proteinG / goal),
      toGo: left > 0 ? `${num(left)} g to go` : 'Goal reached',
    }
  }
  return null
}

/** The live value for a habit with one source; null for several sources (see partRows) or none. */
export function liveValue(habit: Habit, facts: DayFacts, goals: AutoGoals): LiveValue | null {
  const parts = autoParts(habit.auto)
  return parts.length === 1 ? livePart(parts[0]!, facts, goals) : null
}

const PART_LABEL: Record<AutoSource, string> = {
  workout: 'Workout',
  sleep: 'Sleep',
  steps: 'Steps',
  protein: 'Protein',
  phone_times: 'Phone times',
  no_spend: 'No spend',
}

const phonePart = (habit: Habit) => autoParts(habit.auto).find((p) => p.source === 'phone_times')

/** Whether a habit waits for the phone's times, whose night half only arrives the next morning. */
export const isPhoneHabit = (habit: Habit): boolean => phonePart(habit) !== undefined

const spanText = (minutes: number): string =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`

/** The phone's two times as rows: "No phone before 08:30 · 09:12", "Phone down by 23:00 · 23:48 · 48 min late". */
function phoneRows(part: HabitAutoPart, facts: DayFacts): PartRow[] {
  const limit = phoneLimits(part)
  /** `over` is the minutes on the wrong side of the set time; 0 or less keeps it. */
  const row = (
    label: string,
    short: string,
    at: number | undefined,
    over: number,
    side: 'early' | 'late',
    wait: string,
  ) => ({
    label,
    short,
    text:
      at === undefined
        ? wait
        : over > 0
          ? `${clockText(at)} · ${spanText(over)} ${side}`
          : clockText(at),
    ratio: null,
    met: at !== undefined && over <= 0,
    ...(over > 0 ? { late: true } : {}),
  })
  const { up, down } = facts.phone ?? {}
  return [
    row(
      `No phone before ${clockText(limit.up)}`,
      'Morning',
      up,
      up === undefined ? 0 : limit.up - up,
      'early',
      'Not yet',
    ),
    row(
      `Phone down by ${clockText(limit.down)}`,
      'Phone down',
      down,
      down === undefined ? 0 : down - limit.down,
      'late',
      facts.date === todayISODate() ? 'Tonight' : 'Not yet',
    ),
  ]
}

/** When a waiting habit is decided. */
export function settlesLine(habit: Habit, facts: DayFacts): string {
  if (!isPhoneHabit(habit)) return 'settles at 1 AM'
  return facts.date === todayISODate()
    ? 'settles tomorrow morning'
    : 'settles when your phone sends its times'
}

/** What the phone's times still need, for the line under a waiting habit. */
export function phoneNote(habit: Habit, facts: DayFacts): string | null {
  const part = phonePart(habit)
  if (!part) return null
  const limit = phoneLimits(part)
  if (facts.phone?.up !== undefined && facts.phone.up < limit.up)
    return `Your phone was used before ${clockText(limit.up)}, so this will be missed.`
  if (facts.date !== todayISODate())
    return 'Waiting for the times from your phone. MacroDroid sends them at your first unlock after 04:00.'
  return `Your phone sends tonight’s time when you wake up. Use it after ${clockText(limit.down)} and this is missed.`
}

/** One source of a habit that needs several, as the review and Today show it. */
export interface PartRow {
  label: string
  /** A shorter label for Today's one line. */
  short?: string
  /** Known and on the wrong side of its set time (phone times). */
  late?: boolean
  /** "Done", "Not yet", or "6,240 / 7,500". */
  text: string
  /** 0 to 1 for a number source with data; null otherwise. */
  ratio: number | null
  met: boolean
  /** "1,260 to go" for a number source short of its goal. */
  toGo?: string
}

/** Each source of a habit that needs several (phone times are two); null for one source or none. */
export function partRows(habit: Habit, facts: DayFacts, goals: AutoGoals): PartRow[] | null {
  const parts = autoParts(habit.auto)
  if (parts.length < 2 && !isPhoneHabit(habit)) return null
  return parts.flatMap((part) => {
    if (part.source === 'phone_times') return phoneRows(part, facts)
    const met = partMet(part, facts, goals) === true
    const live = livePart(part, facts, goals)
    if (live)
      return {
        label: PART_LABEL[part.source],
        text: `${live.value} / ${live.goal}`,
        ratio: live.ratio,
        met,
        ...(met ? {} : { toGo: live.toGo }),
      }
    return { label: PART_LABEL[part.source], text: met ? 'Done' : 'Not yet', ratio: null, met }
  })
}

/** "Workout ✓ · 6,240 / 7,500": a habit's sources on one line, for Today. */
export function partsLine(rows: PartRow[]): string {
  return rows
    .map((r) => (r.ratio === null ? `${r.short ?? r.label}${r.met ? ' ✓' : ''}` : r.text))
    .join(' · ')
}

/** "1 of 2 parts met · 1,260 steps to go". */
export function partsSub(rows: PartRow[]): string {
  const met = rows.filter((r) => r.met).length
  const togo = rows
    .filter((r) => !r.met && r.toGo && r.toGo !== 'Goal reached')
    .map((r) => `${r.toGo!.replace(' to go', '')} ${r.label.toLowerCase()} to go`)
  return [`${met} of ${rows.length} parts met`, ...togo].join(' · ')
}

/** "Missed at 1 AM · 5,980 / 8,000" for a settled auto habit; each short source when several. */
export function settledLine(habit: Habit, facts: DayFacts, goals: AutoGoals): string {
  // Its rows say which time was late; the night half settled in the morning, not at 1 AM.
  if (isPhoneHabit(habit))
    return facts.date === shiftISODate(todayISODate(), -1)
      ? 'Missed · settled this morning'
      : 'Missed'
  const misses = autoParts(habit.auto)
    .filter((part) => partMet(part, facts, goals) !== true)
    .map((part) => {
      const live = livePart(part, facts, goals)
      if (live)
        return autoParts(habit.auto).length > 1
          ? `${PART_LABEL[part.source].toLowerCase()} ${live.value} / ${live.goal}`
          : `${live.value} / ${live.goal}`
      if (part.source === 'workout') return 'no workout'
      if (part.source === 'no_spend') return 'you spent'
      return `no ${PART_LABEL[part.source].toLowerCase()} data`
    })
  return misses.length ? `Missed at 1 AM · ${misses.join(' · ')}` : 'Missed at 1 AM'
}

/** "Fitbit synced 19:40", or a plain line when this device has not synced. */
export function syncedLine(syncedAt: string | null): string {
  if (!syncedAt) return 'Fitbit has not synced yet'
  const d = new Date(syncedAt)
  return `Fitbit synced ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Habits with a source that waits on Fitbit (steps, sleep, protein). */
export const isFitbitHabit = (habit: Habit): boolean =>
  autoParts(habit.auto).some(
    (p) => p.source === 'steps' || p.source === 'sleep' || p.source === 'protein',
  )

/** The stamp's title once the day is closed with habits still waiting. */
export function waitingTitle(waiting: Habit[]): string {
  if (waiting.some(isPhoneHabit)) return 'Waiting for morning'
  return waiting.some(isFitbitHabit) ? 'Waiting on Fitbit' : 'Waiting for 1 AM'
}

/** What has to happen for one source: "steps reach 8,000", "a workout is finished". */
function partPhrase(part: HabitAutoPart, goals: AutoGoals): string | null {
  if (part.source === 'steps') return `steps reach ${num(part.goal ?? goals.stepsGoal)}`
  if (part.source === 'sleep') return `sleep reaches ${part.hours ?? 7} h`
  if (part.source === 'workout') return 'a workout is finished'
  if (part.source === 'phone_times')
    return `your phone is down by ${clockText(phoneLimits(part).down)}`
  const protein = part.goal ?? goals.proteinGoal
  if (part.source === 'protein' && protein) return `protein reaches ${num(protein)} g`
  return null
}

/**
 * What has to happen for one waiting habit: "steps reach 8,000", "Gym is met". With several sources,
 * only the ones not met yet (from `facts` when given).
 */
export function waitingPhrase(habit: Habit, goals: AutoGoals, facts?: DayFacts): string {
  const parts = autoParts(habit.auto).filter(
    (part) => !facts || partMet(part, facts, goals) !== true,
  )
  const phrases = parts.map((part) => partPhrase(part, goals))
  if (parts.length === 0 || phrases.some((p) => p === null)) return `${habit.name} is met`
  return phrases.join(' and ')
}

/** "If steps reach 8,000 the day is won. If not, it's stamped lost at 1 AM." */
export function waitingOutcome(waiting: Habit[], goals: AutoGoals, facts?: DayFacts): string {
  const phrases = waiting.map((h) => waitingPhrase(h, goals, facts))
  const when = waiting.some(isPhoneHabit) ? 'by morning' : 'at 1 AM'
  return `If ${phrases.join(' and ')} the day is won. If not, it's stamped lost ${when}.`
}

// ---- Today's band and badges -------------------------------------------------------------

/** One open day for the band's "Finish open days" list. */
export interface FinishRow {
  date: string
  toDecide: number
  lost: boolean
  closesTonight: boolean
  isToday: boolean
}

export type FinishTone = 'warn' | 'lost' | 'plain'

/** The row's title, its second line and which colour the line takes. */
export function finishRowView(row: FinishRow): { title: string; line: string; tone: FinishTone } {
  const title = row.isToday ? 'Today' : dayLabel(row.date)
  if (row.closesTonight)
    return { title, line: `Closes tonight · ${row.toDecide} to decide`, tone: 'warn' }
  if (row.lost)
    return {
      title,
      line: `Lost · ${row.toDecide} to log · till ${lastDayLabel(row.date)}`,
      tone: 'lost',
    }
  if (row.isToday)
    return { title, line: `Window closed · ${row.toDecide} to decide`, tone: 'plain' }
  return {
    title,
    line: `${row.toDecide} to decide · till ${lastDayLabel(row.date)}`,
    tone: 'plain',
  }
}

/** The review button's label and the band's sub line while the window is open. */
export function reviewBandLine(needs: number, syncing: number): { button: string; sub: string } {
  const sub =
    needs === 0 && syncing === 0
      ? 'Nothing left to decide'
      : [`${needs} need you`, syncing > 0 ? `${syncing} still syncing` : '']
          .filter(Boolean)
          .join(' · ')
  return { button: needs > 0 ? `Review · ${needs} need you` : 'Review the day', sub }
}

/** The Habits tab's badge: habits to decide on open days, plus today's from the review hour on. */
export function badgeCount(args: {
  openDays: Pick<FinishRow, 'toDecide'>[]
  todayToDecide: number
  hour: number
  startHour: number
  todayInList: boolean
}): number {
  const { openDays, todayToDecide, hour, startHour, todayInList } = args
  const today = !todayInList && hour >= startHour ? todayToDecide : 0
  return openDays.reduce((sum, d) => sum + d.toDecide, 0) + today
}

/** Whether the "Settled overnight" line shows: from 01:00 to 12:00. */
export function overnightShows(hour: number): boolean {
  return hour >= 1 && hour < 12
}

/** "Steps 8,412 · Sleep 7 h 05 m" from a day's facts for its auto habits. */
export function overnightDetail(habits: Habit[], facts: DayFacts, goals: AutoGoals): string {
  const parts: string[] = []
  const seen = new Set<AutoSource>()
  for (const habit of habits) {
    for (const part of autoParts(habit.auto)) {
      if (seen.has(part.source)) continue
      const live = livePart(part, facts, goals)
      if (!live) continue
      seen.add(part.source)
      parts.push(`${PART_LABEL[part.source]} ${live.value}`)
    }
  }
  return parts.slice(0, 2).join(' · ')
}

/** The stamp's second line: "Run 4" when won, "Protein 2 of 3 done. Top reason: Forgot." when lost. */
export function stampLine(args: {
  won: boolean
  done: number
  due: number
  run: number
  topReason: string | null
}): string {
  const { won, done, due, run, topReason } = args
  if (won) return run > 0 ? `Run ${run} ${run === 1 ? 'day' : 'days'}` : 'Everything due is done.'
  const missed = due - done
  const base = `${missed} ${missed === 1 ? 'habit' : 'habits'} not done.`
  return topReason ? `${base} Top reason: ${topReason}.` : base
}
