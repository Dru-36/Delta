/**
 * "Why it slipped" on a habit's page: one month of a habit's misses read
 * against sleep, the weekday and nights out, plus what was said. Pure; every line must be true for
 * the data given, and a pattern shows only when it holds on enough misses.
 */
import type { DayRecord } from '../../life/data/dayRules'
import {
  REASON_LABEL,
  REASON_NOUN,
  UNSAID_LABEL,
  bucketBreakdown,
  type BucketReason,
} from '../../life/data/missBuckets'
import { shiftISODate } from '../../life/shared/lib/dates'

/** Under this many minutes asleep is a short night. */
export const SHORT_NIGHT = 6 * 60
/** This many minutes or more is a full night. */
export const FULL_NIGHT = 7 * 60
/** Misses before any pattern shows. */
export const PATTERN_MIN = 3
/** Full nights needed before "Over 7h, you never missed" is said. */
export const FULL_NIGHTS_MIN = 4

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export type PatternId = 'sleep' | 'rested' | 'weekday' | 'night_out'

export interface Pattern {
  id: PatternId
  /** The big light figure: "75%", "0". */
  figure: string
  text: string
}

export interface SaidSlice {
  key: BucketReason | 'unsaid' | 'older' | 'other'
  label: string
  count: number
}

export interface MonthInsight {
  misses: number
  /** "Mostly *short nights*." as parts; null under 2 misses or with nothing to say. */
  lead: { pre: string; strong: string } | null
  patterns: Pattern[]
  /** Main reasons said, most first (top four, then Other), then Not said and Older. */
  said: SaidSlice[]
  /** One rule-based suggestion tied to the strongest pattern, or null. */
  tryNext: string | null
}

const weekdayOf = (iso: string): number => {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}
const pct = (part: number, whole: number) => Math.round((part / whole) * 100)
const plural = (day: number) => `${DAY_NAMES[day]}s`
const andJoin = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0]!

/** The one or two weekdays holding at least 60% of `dates` (each at least twice), or null. */
export function topWeekdays(dates: string[]): number[] | null {
  if (dates.length < 2) return null
  const counts = new Array<number>(7).fill(0)
  for (const date of dates) counts[weekdayOf(date)]! += 1
  const ranked = counts
    .map((count, day) => ({ day, count }))
    .sort((a, b) => b.count - a.count || a.day - b.day)
  const [first, second] = ranked as [{ day: number; count: number }, { day: number; count: number }]
  if (first.count >= 2 && first.count / dates.length >= 0.6) return [first.day]
  if (second.count >= 2 && (first.count + second.count) / dates.length >= 0.6)
    return [first.day, second.day].sort((a, b) => a - b)
  return null
}

export function missInsight(args: {
  habitId: string
  days: Array<Pick<DayRecord, 'date' | 'misses'>>
  /** The month (to is today for the current month), both included. */
  from: string
  to: string
  /** Minutes asleep the night before each date; missing or null means no data. */
  sleep: ReadonlyMap<string, number | null>
  /** Dates with night-out spend in Money. */
  nightOuts: ReadonlySet<string>
  /** Dates the habit was done. */
  doneDates: ReadonlySet<string>
}): MonthInsight {
  const missed = args.days
    .filter((d) => d.date >= args.from && d.date <= args.to)
    .flatMap((d) =>
      (d.misses ?? [])
        .filter((m) => m.kind === 'habit' && m.refId === args.habitId)
        .map((miss) => ({ date: d.date, miss })),
    )
  const n = missed.length
  const dates = missed.map((m) => m.date)
  const asleep = (date: string) => args.sleep.get(date) ?? null

  // Ranked candidates for the lead and the suggestion: [share, pattern].
  const strong: Array<{ id: Exclude<PatternId, 'rested'>; share: number }> = []
  const patterns: Pattern[] = []

  if (n >= PATTERN_MIN) {
    const short = dates.filter((d) => {
      const m = asleep(d)
      return m !== null && m > 0 && m < SHORT_NIGHT
    })
    if (short.length >= 2 && short.length / n >= 0.5) {
      strong.push({ id: 'sleep', share: short.length / n })
      patterns.push({
        id: 'sleep',
        figure: `${pct(short.length, n)}%`,
        text: `of misses came after under 6 hours of sleep (${short.length} of ${n}).`,
      })
      const missedSet = new Set(dates)
      const full = [...new Set([...dates, ...args.doneDates])].filter(
        (d) => d >= args.from && d <= args.to && (asleep(d) ?? 0) >= FULL_NIGHT,
      )
      if (full.length >= FULL_NIGHTS_MIN && !full.some((d) => missedSet.has(d)))
        patterns.push({
          id: 'rested',
          figure: '0',
          text: `misses on the ${full.length} days after 7 hours of sleep or more.`,
        })
    }
    const days = topWeekdays(dates)
    if (days) {
      const on = dates.filter((d) => days.includes(weekdayOf(d))).length
      strong.push({ id: 'weekday', share: on / n })
      patterns.push({
        id: 'weekday',
        figure: `${pct(on, n)}%`,
        text: `of misses fell on ${andJoin(days.map(plural))} (${on} of ${n}).`,
      })
    }
    const after = dates.filter((d) => args.nightOuts.has(shiftISODate(d, -1)))
    if (after.length >= 2 && after.length / n >= 0.4) {
      strong.push({ id: 'night_out', share: after.length / n })
      patterns.push({
        id: 'night_out',
        figure: `${pct(after.length, n)}%`,
        text: `of misses came the day after a night out (${after.length} of ${n}).`,
      })
    }
  }
  strong.sort((a, b) => b.share - a.share)
  const top = strong[0]

  const bd = bucketBreakdown(missed.map((m) => m.miss))
  const said: SaidSlice[] = bd.topReasons
    .slice(0, 4)
    .map((r) => ({ key: r.reason, label: REASON_LABEL[r.reason], count: r.count }))
  const rest = bd.topReasons.slice(4).reduce((s, r) => s + r.count, 0)
  if (rest) said.push({ key: 'other', label: 'Other', count: rest })
  if (bd.unsaid) said.push({ key: 'unsaid', label: UNSAID_LABEL, count: bd.unsaid })
  if (bd.older) said.push({ key: 'older', label: 'Older', count: bd.older })

  let lead: MonthInsight['lead'] = null
  if (n >= 2) {
    if (top?.id === 'sleep') lead = { pre: 'Mostly ', strong: 'short nights' }
    else if (top?.id === 'night_out') lead = { pre: 'Mostly after ', strong: 'nights out' }
    else if (top?.id === 'weekday') {
      const days = topWeekdays(dates)!
      lead = { pre: 'Mostly on ', strong: andJoin(days.map(plural)) }
    } else {
      const said1 = bd.topReasons[0]
      if (said1 && said1.count >= 2 && said1.count * 2 > n)
        lead = { pre: 'Mostly ', strong: REASON_NOUN[said1.reason] }
    }
  }

  let tryNext: string | null = null
  if (top?.id === 'sleep') {
    // The nights before the short-sleep misses: a lights-out time on the one or two that matter.
    const nights = dates
      .filter((d) => {
        const m = asleep(d)
        return m !== null && m > 0 && m < SHORT_NIGHT
      })
      .map((d) => shiftISODate(d, -1))
    const which = topWeekdays(nights)
    tryNext = which
      ? `Lights out by 23:00 on ${andJoin(which.map((d) => DAY_NAMES[d]!))} nights.`
      : 'Lights out by 23:00 on the nights before it is due.'
  } else if (top?.id === 'weekday') {
    tryNext = `Give it a set time on ${andJoin(topWeekdays(dates)!.map(plural))}.`
  } else if (top?.id === 'night_out') {
    tryNext = 'The day after a night out, plan a smaller version of it.'
  }

  return { misses: n, lead, patterns, said, tryNext }
}

/** First and last date of a month as ISO, from any date in it. */
export function monthRange(iso: string): { from: string; to: string } {
  const [y = 1970, m = 1] = iso.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const mm = String(m).padStart(2, '0')
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` }
}
