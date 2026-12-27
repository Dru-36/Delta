/**
 * Record and verdict wording: pure functions, no database.
 * Every sentence here must be true for the days it is given.
 */

import { bestWonRun, wonRun, type DayMiss, type DayRecord } from '../../data/dayRules'
import {
  bucketBreakdown,
  isBucketMiss,
  isUnsaidMiss,
  type BucketCount,
} from '../../data/missBuckets'
import { missLabel } from '../../data/missReasons'

type DayLite = Pick<DayRecord, 'date' | 'verdict' | 'paused'>

/** Won, lost and paused days among the given rows. A paused day never has a verdict. */
export function recordCounts(days: DayLite[]): { won: number; lost: number; paused: number } {
  let won = 0
  let lost = 0
  let paused = 0
  for (const row of days) {
    if (row.paused) paused += 1
    else if (row.verdict === 'won') won += 1
    else if (row.verdict === 'lost') lost += 1
  }
  return { won, lost, paused }
}

/** The misses logged on lost days: what "why days were lost" counts. Won and paused days do not feed it. */
export function lostDayMisses(
  days: Array<Pick<DayRecord, 'verdict' | 'paused' | 'misses'>>,
): DayMiss[] {
  return days.filter((row) => row.verdict === 'lost' && !row.paused).flatMap((row) => row.misses)
}

export interface RecordBreakdown {
  /** All misses read. */
  total: number
  /** By bucket, then main reason: each miss counted once, under what started it. */
  buckets: BucketCount[]
  /** Misses saved before the bucket list, each with its old label and "(older)", most first. */
  older: Array<{ label: string; count: number }>
  olderCount: number
  /** Misses closed without a reason ("Not said"): apart from both. */
  unsaidCount: number
}

/** "Why days were lost": buckets with their main reasons; not-said and older misses apart. */
export function recordBreakdown(misses: DayMiss[]): RecordBreakdown {
  const counted = bucketBreakdown(misses)
  const labels = new Map<string, number>()
  for (const miss of misses) {
    if (isBucketMiss(miss) || isUnsaidMiss(miss)) continue
    const label = missLabel(miss)
    const full = label.endsWith('(older)') ? label : `${label} (older)`
    labels.set(full, (labels.get(full) ?? 0) + 1)
  }
  const older = [...labels.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  return {
    total: counted.total,
    buckets: counted.buckets,
    older,
    olderCount: counted.older,
    unsaidCount: counted.unsaid,
  }
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** "MON 02 NOV" for the stamp. */
export function stampDateLabel(iso: string): string {
  // A missing part stays NaN, as before the types were tightened.
  const [y = NaN, m = NaN, d = NaN] = iso.slice(0, 10).split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return `${WEEKDAYS[date.getDay()]} ${String(d).padStart(2, '0')} ${MONTHS[m - 1]}`
}

const WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
]

/** "Four" up to ten, digits after: for the start of a sentence. */
function countWord(n: number): string {
  return WORDS[n] ?? String(n)
}

export interface StreakLine {
  title: string
  line: string
}

/**
 * The streak card under the stamp. `days` must include the day just closed
 * (`today`). The best is compared with every other run, so "a new best" and
 * "N more wins to beat it" are only said when they are true.
 */
export function streakLine(days: DayLite[], today: string): StreakLine {
  const todayRow = days.find((row) => row.date === today)
  const others = days.filter((row) => row.date !== today)
  // Without today: the old best, and the run that today extends or ends.
  const priorBest = bestWonRun(others, today)
  if (todayRow?.verdict === 'won') {
    const run = wonRun(days, today)
    const title = `${run}-day streak`
    if (run > priorBest) {
      return {
        title,
        line:
          priorBest === 0
            ? run === 1
              ? 'Your first won day.'
              : 'Your best run yet.'
            : `A new best. The old best was ${priorBest}.`,
      }
    }
    if (run === priorBest) return { title, line: 'Level with your best. One more win to beat it.' }
    const more = priorBest - run + 1
    return {
      title,
      line: `Best is ${priorBest}. ${countWord(more)} more win${more === 1 ? '' : 's'} to beat it.`,
    }
  }
  const ended = wonRun(others, today)
  const best = bestWonRun(days, today)
  if (best === 0) return { title: 'No streak yet', line: 'Win tomorrow to start one.' }
  return {
    title: ended > 0 ? `${ended}-day streak ended` : 'No streak running',
    line: `Best is ${best}. Win tomorrow to start a new run.`,
  }
}
