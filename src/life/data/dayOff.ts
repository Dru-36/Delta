/**
 * Days off: a stretch of days set aside for a reason (rest, a vacation, being sick, an injury, a
 * festival or event) with the habits it pauses. Pure functions, dates in and out. The stretches are
 * kept in the synced settings (AppSettings.dayOffs); src/life/services/dayOffs.ts writes them and
 * marks each paused habit's day.
 */
import { formatShortDate, shiftISODate } from '../shared/lib/dates'
import { PAUSE_LABEL, type PauseKind } from './dayRules'

export interface DayOff {
  id: string
  kind: PauseKind
  /** First day, YYYY-MM-DD. */
  from: string
  /** Last day, or null until the owner is back. */
  to: string | null
  /** Ids of the habits it pauses; every other habit counts as usual. */
  habits: string[]
  /** Single habit days taken back out of it, as "date:habitId" (the owner said it counts). */
  except?: string[]
}

/** The most rest days in a week, Monday to Sunday. Other reasons have no limit. */
export const REST_PER_WEEK = 2

export type DayOffLength = 'today' | 'dates' | 'open'

/** How long each reason starts on. */
export const DEFAULT_LENGTH: Record<PauseKind, DayOffLength> = {
  rest: 'today',
  travel: 'dates',
  sick: 'today',
  injury: 'open',
  occasion: 'today',
}

export const exceptKey = (date: string, habitId: string) => `${date}:${habitId}`

export const coversDate = (off: Pick<DayOff, 'from' | 'to'>, date: string): boolean =>
  date >= off.from && (off.to === null || date <= off.to)

/** The day off a date falls in. They never overlap (see carve). */
export const dayOffOn = (offs: readonly DayOff[], date: string): DayOff | undefined =>
  offs.find((off) => coversDate(off, date))

/** The next day off that has not started by `today`. */
export const nextDayOff = (offs: readonly DayOff[], today: string): DayOff | undefined =>
  offs.filter((off) => off.from > today).sort((a, b) => a.from.localeCompare(b.from))[0]

/** Whether a day off pauses this habit on this date. */
export const pausesHabit = (off: DayOff, habitId: string, date: string): boolean =>
  coversDate(off, date) &&
  off.habits.includes(habitId) &&
  !off.except?.includes(exceptKey(date, habitId))

/** Whole days from one date to another, both counted. */
export function daysIn(from: string, to: string): number {
  const ms = Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)
  return Math.round(ms / 86_400_000) + 1
}

/**
 * Clears a stretch of dates out of the list, so a new day off never overlaps an old one: a day off
 * it covers goes, one it cuts into keeps the days on either side.
 */
export function carve(
  offs: readonly DayOff[],
  from: string,
  to: string | null,
  newId: () => string,
): DayOff[] {
  const out: DayOff[] = []
  for (const off of offs) {
    const apart = (to !== null && to < off.from) || (off.to !== null && off.to < from)
    if (apart) {
      out.push(off)
      continue
    }
    const before = off.from < from
    const after = to !== null && (off.to === null || off.to > to)
    if (before) out.push({ ...off, to: shiftISODate(from, -1) })
    if (after) out.push({ ...off, id: before ? newId() : off.id, from: shiftISODate(to, 1) })
  }
  return out.sort((a, b) => a.from.localeCompare(b.from))
}

/** Monday of the week holding a date. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T12:00:00`).getDay()
  return shiftISODate(date, -((day + 6) % 7))
}

/** The Mondays of the weeks where these rest days go over the limit (`used` are other rest days). */
export function overRestLimit(dates: readonly string[], used: ReadonlySet<string>): string[] {
  const perWeek = new Map<string, number>()
  for (const date of new Set([...dates, ...used]))
    perWeek.set(weekStart(date), (perWeek.get(weekStart(date)) ?? 0) + 1)
  return [...new Set(dates.map(weekStart))].filter((w) => (perWeek.get(w) ?? 0) > REST_PER_WEEK)
}

/** Every date from one to another, both included. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = shiftISODate(d, 1)) out.push(d)
  return out
}

/** "Sat 26 Dec" */
export const weekdayDate = (date: string): string =>
  `${new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })} ${formatShortDate(date)}`

/** "today", "until 3 Jan" or "until you're back": how long a pause that covers `date` lasts. */
export function untilText(off: Pick<DayOff, 'to'>, date: string, today: string): string {
  if (off.to === null) return "until you're back"
  if (off.to > date) return `until ${formatShortDate(off.to)}`
  return date === today ? 'today' : `on ${formatShortDate(date)}`
}

/** "Rest day", "Vacation · day 1 of 9", "Injury · day 3", "Vacation starts Sat 26 Dec". */
export function dayOffTitle(off: DayOff, date: string): string {
  const name = off.kind === 'rest' ? 'Rest day' : PAUSE_LABEL[off.kind]
  if (date < off.from) return `${name} starts ${weekdayDate(off.from)}`
  const day = daysIn(off.from, date)
  if (off.to === null) return `${name} · day ${day}`
  const total = daysIn(off.from, off.to)
  return total > 1 ? `${name} · day ${day} of ${total}` : name
}

/** "A and B", "4 habits", "Everything" or "No habits". */
export function pausedNames(names: readonly string[], all: number): string {
  if (names.length === 0) return 'No habits'
  if (names.length === all && all > 1) return 'Everything'
  return names.length > 2 ? `${names.length} habits` : names.join(' and ')
}

/** The heading over paused habits in the evening review: "On vacation", "Rest day"… */
export const OFF_HEADING: Record<PauseKind, string> = {
  rest: 'Rest day',
  travel: 'On vacation',
  sick: 'Off sick',
  injury: 'Injured',
  occasion: 'Festival or event',
}

/**
 * What a paused habit's card says: "On hold until 3 Jan", then "Vacation. Picks up at 12 on Mon 4
 * Jan". Without a day off (one habit set aside by itself) it is on hold today.
 */
export function holdWords(
  kind: PauseKind,
  off: Pick<DayOff, 'to'> | undefined,
  streak: number,
  today: string,
): { title: string; sub: string } {
  const to = off ? off.to : today
  const when =
    to === null
      ? "when you're back"
      : to <= today
        ? 'tomorrow'
        : `on ${weekdayDate(shiftISODate(to, 1)).replaceAll(' ', '\u00a0')}`
  return {
    title: `On hold ${untilText({ to }, today, today)}`,
    sub: `${PAUSE_LABEL[kind]}. ${streak > 0 ? `Picks up at ${streak}` : 'Starts again'} ${when}`,
  }
}
