/**
 * The evening review's one question: a guess at why the day's habits were
 * missed, the reasons offered as chips, and the sentence's list of habits. Pure, no database.
 *
 * The guess, in order:
 *  1. under 6 h asleep the night before the day → slept badly ("5h 10m of sleep");
 *  2. night-out spend in Money the evening before → night out;
 *  3. the usual reason for the habits missed tonight → that reason;
 *  otherwise none, and nothing is preselected.
 */
import type { DayRecord } from '../../data/dayRules'
import { missPicks, type BucketReason } from '../../data/missBuckets'
import { shiftISODate } from '../../shared/lib/dates'

/** Under this many minutes asleep counts as a short night. */
export const SHORT_SLEEP_MINUTES = 6 * 60
/** How far back "most used" looks. */
export const USED_WINDOW_DAYS = 90
/** Chips shown before "More…". */
export const CHIP_COUNT = 6
/** What fills the chip row when there is too little history. */
export const DEFAULT_CHIPS: BucketReason[] = [
  'slept_badly',
  'worked_late',
  'tired_low',
  'night_out',
  'away_home',
  'no_drive',
]

export interface MissGuess {
  reason: BucketReason
  /** What the guess is from: "5h 10m of sleep", "a night out in Money last night", "your usual reason". */
  because: string
  source: 'sleep' | 'night_out' | 'usual'
}

/** "5h 10m" from minutes. */
export function hoursMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  return `${Math.floor(total / 60)}h ${total % 60}m`
}

export function missGuess(args: {
  /** Minutes asleep the night before the day under review; null with no data. */
  asleepMinutes: number | null
  /** Night-out spend on the evening before the day under review. */
  nightOutLastNight: boolean
  /** The usual reason for the habits missed tonight. */
  usual: BucketReason | null
}): MissGuess | null {
  const { asleepMinutes, nightOutLastNight, usual } = args
  if (asleepMinutes !== null && asleepMinutes > 0 && asleepMinutes < SHORT_SLEEP_MINUTES)
    return {
      reason: 'slept_badly',
      because: `${hoursMinutes(asleepMinutes)} of sleep`,
      source: 'sleep',
    }
  if (nightOutLastNight)
    return { reason: 'night_out', because: 'a night out in Money last night', source: 'night_out' }
  if (usual) return { reason: usual, because: 'your usual reason', source: 'usual' }
  return null
}

/**
 * Main reasons across every miss in the `windowDays` before `date` (the day itself left out), most
 * used first; ties go to the most recent.
 */
export function mostUsedReasons(
  days: Pick<DayRecord, 'date' | 'misses'>[],
  date: string,
  windowDays = USED_WINDOW_DAYS,
): BucketReason[] {
  const from = shiftISODate(date, -windowDays)
  const tally = new Map<BucketReason, { count: number; last: string }>()
  for (const day of days) {
    if (day.date < from || day.date >= date) continue
    for (const miss of day.misses ?? []) {
      const main = missPicks(miss)[0]
      if (!main) continue
      const slot = tally.get(main.reason) ?? { count: 0, last: '' }
      tally.set(main.reason, {
        count: slot.count + 1,
        last: day.date > slot.last ? day.date : slot.last,
      })
    }
  }
  return [...tally.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].last.localeCompare(a[1].last))
    .map(([reason]) => reason)
}

/**
 * The chip row: the guess first, then the one picked (so it always shows), then the most used,
 * filled up with the defaults; no repeats, `max` at most.
 */
export function chipReasons(
  args: { guess: BucketReason | null; selected: BucketReason | null; used: BucketReason[] },
  max = CHIP_COUNT,
): BucketReason[] {
  const all = [args.guess, args.selected, ...args.used, ...DEFAULT_CHIPS].filter(
    (r): r is BucketReason => r != null,
  )
  return [...new Set(all)].slice(0, max)
}

export interface NamePart {
  text: string
  /** A habit's name (set in bold); joining words are plain. */
  strong: boolean
}

/** "X", "X and Y", "X, Y and Z", "X, Y and 2 more": the habits in the sentence. */
export function missedNames(names: string[]): NamePart[] {
  const name = (text: string): NamePart => ({ text, strong: true })
  const plain = (text: string): NamePart => ({ text, strong: false })
  if (names.length === 0) return []
  if (names.length === 1) return [name(names[0]!)]
  if (names.length === 2) return [name(names[0]!), plain(' and '), name(names[1]!)]
  if (names.length === 3)
    return [name(names[0]!), plain(', '), name(names[1]!), plain(' and '), name(names[2]!)]
  return [name(names[0]!), plain(', '), name(names[1]!), plain(` and ${names.length - 2} more`)]
}
