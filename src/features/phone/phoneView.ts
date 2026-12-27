/**
 * What the Phone card and its pop-up show for a date, worked out from the phone's sessions
 * (phoneUse.ts) and, for first use and phone down, the morning message habits use (phoneTimes.ts),
 * so the screen and the habit never disagree. Pure: no reads, no clock of its own.
 */
import type { PhoneTimesByDate } from '../../life/services/phoneTimes'
import {
  PHONE_DAY_START,
  phoneDay,
  type PhoneSession,
  type PhoneUse,
} from '../../life/services/phoneUse'
import { shiftISODate } from '../../life/shared/lib/dates'

const DAY = 24 * 60
/** Full days needed before "than usual" means anything. */
export const USUAL_DAYS = 3
/** Days the usual and the two-week chart look back over. */
const WINDOW = 14

export interface PhoneLimits {
  up: number
  down: number
}

export interface PhoneRow {
  date: string
  up: number | null
  down: number | null
}

export interface PhoneView {
  date: string
  /** Still going: its last use isn't known yet. */
  live: boolean
  sessions: PhoneSession[]
  first: number | null
  /** Last use; null while the day is live. Over 1440 is after midnight. */
  down: number | null
  unlocks: number | null
  screenMin: number | null
  /** The longest time between two sessions. */
  gap: { from: number; to: number } | null
  /** Averages over the full days before this one; by the same time of day while it is live. */
  usual: { unlocks: number; screenMin: number } | null
  /** Minutes from the date's midnight when the newest message was sent, for a live day. */
  asOf: number | null
  /** Up to 14 finished days, oldest first, ending with this one (or the day before a live one). */
  rows: PhoneRow[]
  /** Unlocks on each of those 14 dates; null where nothing was collected. */
  unlocksByDay: (number | null)[]
  /** Average unlocks over the last 7 of them and the 7 before; null with fewer than 3 days. */
  week: { last: number | null; before: number | null }
}

const lengthOf = ([start, end]: PhoneSession) => (end === null ? 0 : end - start)
const sum = (list: number[]) => list.reduce((total, n) => total + n, 0)
const mean = (list: number[]) => (list.length ? Math.round(sum(list) / list.length) : null)

function minutesSince(date: string, at: Date): number {
  return Math.round((at.getTime() - new Date(`${date}T00:00:00`).getTime()) / 60_000)
}

/** Longest stretch between one session's end and the next one's start. */
export function longestGap(sessions: PhoneSession[]): { from: number; to: number } | null {
  let best: { from: number; to: number } | null = null
  let last: number | null = null
  for (const [start, end] of sessions) {
    if (last !== null && start > last && (best === null || start - last > best.to - best.from))
      best = { from: last, to: start }
    last = Math.max(last ?? 0, end ?? start)
  }
  return best
}

export function buildPhoneView(
  date: string,
  use: PhoneUse,
  times: PhoneTimesByDate,
  now: Date = new Date(),
): PhoneView {
  const sent = use.asOf ? new Date(use.asOf) : null
  /** A day is over once the phone has reported after it ended, at 04:00 the next morning. */
  const isOver = (d: string) =>
    d < phoneDay(now) &&
    (times[d]?.down !== undefined ||
      (sent !== null && minutesSince(d, sent) >= DAY + PHONE_DAY_START))
  const sessionsOf = (d: string) => use.days[d] ?? []
  const firstOf = (d: string) => times[d]?.up ?? sessionsOf(d)[0]?.[0] ?? null
  const downOf = (d: string) => {
    if (!isOver(d)) return null
    const known = times[d]?.down
    if (known !== undefined) return known
    const ends = sessionsOf(d).map(([start, end]) => end ?? start)
    return ends.length ? Math.max(...ends) : null
  }
  // Collecting starts partway through a day, so the first one is never a full day.
  const firstCollected = Object.keys(use.days).sort()[0]
  const isFull = (d: string) =>
    isOver(d) && firstCollected !== undefined && d > firstCollected && sessionsOf(d).length > 0

  const live = !isOver(date)
  const sessions = sessionsOf(date)
  const asOf = live && sent ? minutesSince(date, sent) : null

  const before = Array.from({ length: WINDOW }, (_, i) => shiftISODate(date, -1 - i)).filter(isFull)
  const until = asOf ?? Infinity
  const usual =
    before.length >= USUAL_DAYS && (!live || asOf !== null)
      ? {
          unlocks: mean(before.map((d) => sessionsOf(d).filter(([s]) => s <= until).length)) ?? 0,
          screenMin:
            mean(
              before.map((d) =>
                sum(sessionsOf(d).map(([s, e]) => Math.max(0, Math.min(e ?? s, until) - s))),
              ),
            ) ?? 0,
        }
      : null

  const end = live ? shiftISODate(date, -1) : date
  const dates = Array.from({ length: WINDOW }, (_, i) => shiftISODate(end, i - WINDOW + 1))
  const rows = dates
    // The day collecting began has no true first use unless the morning message gave it.
    .map((d) => ({
      date: d,
      up: d === firstCollected ? (times[d]?.up ?? null) : firstOf(d),
      down: downOf(d),
    }))
    .filter((row) => row.up !== null || row.down !== null)
  const unlocksByDay = dates.map((d) => (isFull(d) ? sessionsOf(d).length : null))
  const average = (list: (number | null)[]) => {
    const known = list.filter((n): n is number => n !== null)
    return known.length >= USUAL_DAYS ? mean(known) : null
  }

  return {
    date,
    live,
    sessions,
    first: firstOf(date),
    down: downOf(date),
    unlocks: sessions.length || null,
    screenMin: sessions.length ? sum(sessions.map(lengthOf)) : null,
    gap: longestGap(sessions),
    usual,
    asOf,
    rows,
    unlocksByDay,
    week: { last: average(unlocksByDay.slice(7)), before: average(unlocksByDay.slice(0, 7)) },
  }
}

/** How the finished days did against the set times. */
export function phoneRecord(rows: PhoneRow[], limit: PhoneLimits) {
  const nights = rows.filter((r) => r.down !== null)
  const mornings = rows.filter((r) => r.up !== null)
  const down = nights.filter((r) => (r.down as number) <= limit.down)
  const up = mornings.filter((r) => (r.up as number) >= limit.up)
  return {
    nights: nights.length,
    nightsMet: down.length,
    morningsMet: up.length,
    bothMet: down.filter((r) => r.up !== null && r.up >= limit.up).length,
  }
}

/** The pop-up's one closing sentence, or null when the days say nothing yet. */
export function phoneSentence(
  view: PhoneView,
  limit: PhoneLimits,
  clock: (minutes: number) => string,
  length: (minutes: number) => string,
): string | null {
  const early = view.rows.filter((r) => r.up !== null && r.up < limit.up && r.down !== null)
  if (early.length >= 2 && early.every((r) => (r.down as number) > limit.down))
    return `All ${early.length} days you started on your phone early also ended late.`
  if (view.gap)
    return `Your longest break was ${length(view.gap.to - view.gap.from)}, from ${clock(view.gap.from)} to ${clock(view.gap.to)}.`
  return null
}
