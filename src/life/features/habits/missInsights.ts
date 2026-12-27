/**
 * What gets in the way of one habit
 * ---------------------------------
 * Pure: the habit's misses over the last 90 days counted by bucket and reason (each miss once,
 * under what started it), the reasons that often come along, the days set aside by kind, and a
 * 28-day strip coloured by bucket. Not-said misses and misses saved before the bucket list are
 * counted apart.
 */
import type { DayRecord, PauseKind } from '../../data/dayRules'
import { PAUSE_KINDS, PAUSE_LABEL } from '../../data/dayRules'
import {
  BUCKET_LABEL,
  REASON_LABEL,
  bucketBreakdown,
  isBucketMiss,
  isUnsaidMiss,
  missPicks,
  type BucketReason,
  type MissBucket,
} from '../../data/missBuckets'
import { addDays } from './habitMetrics'
import type { Habit, HabitLog } from './types'

export const MISS_WINDOW_DAYS = 90
export const MISS_STRIP_DAYS = 28
/** Misses (bucket or older) in the window before the section shows. */
export const MISS_MIN_EXACT = 3

export type StripState = 'done' | 'older' | 'unsaid' | 'set_aside' | 'none' | MissBucket

export interface StripDay {
  date: string
  state: StripState
}

export interface ReasonRow {
  reason: BucketReason
  bucket: MissBucket
  label: string
  bucketLabel: string
  count: number
}

export interface MissInsights {
  /** Every miss in the window, bucket and older. */
  total: number
  /** Misses with a bucket reason (Y in "X of Y misses"). */
  counted: number
  /** "Mostly Social: night out or party on 4 of 9 misses." as parts, so the bucket can be bold. Null when only older misses exist. */
  lead: { bucket: string; rest: string } | null
  topBucket: MissBucket | null
  /** The three most common main reasons. */
  rows: ReasonRow[]
  /** "Night out or party: also slept badly 2 of 2." */
  alsoLines: string[]
  /** "Set aside: Injury 2, Rest 1." */
  setAside: string | null
  /** "2 not said." */
  unsaid: string | null
  /** "3 older misses." */
  older: string | null
  strip: StripDay[]
}

export function missInsights(
  habit: Habit,
  days: DayRecord[],
  logs: HabitLog[],
  today: string,
): MissInsights | null {
  const windowStart = addDays(today, -(MISS_WINDOW_DAYS - 1))
  const mine = days
    .filter((day) => day.date >= windowStart && day.date <= today)
    .flatMap((day) =>
      day.misses
        .filter((m) => m.kind === 'habit' && m.refId === habit.id)
        .map((miss) => ({ date: day.date, miss })),
    )
  if (mine.length < MISS_MIN_EXACT) return null

  const breakdown = bucketBreakdown(mine.map((e) => e.miss))
  const top = breakdown.topReasons[0]
  const lead = top
    ? {
        bucket: BUCKET_LABEL[top.bucket],
        rest: `: ${REASON_LABEL[top.reason].toLowerCase()} on ${top.count} of ${breakdown.counted} miss${breakdown.counted === 1 ? '' : 'es'}.`,
      }
    : null

  const rows: ReasonRow[] = breakdown.topReasons.slice(0, 3).map((r) => ({
    reason: r.reason,
    bucket: r.bucket,
    label: REASON_LABEL[r.reason],
    bucketLabel: BUCKET_LABEL[r.bucket],
    count: r.count,
  }))

  // A main reason that often comes with the same other one (at least twice, in half or more of its misses).
  const alsoLines = breakdown.topReasons
    .slice(0, 3)
    .flatMap((r) => {
      const a = r.also[0]
      return a && a.count >= 2 && a.count * 2 >= r.count
        ? [
            `${REASON_LABEL[r.reason]}: also ${REASON_LABEL[a.reason].toLowerCase()} ${a.count} of ${r.count}.`,
          ]
        : []
    })
    .slice(0, 2)

  const aside = new Map<PauseKind, number>()
  for (const log of logs) {
    if (log.habitId === habit.id && log.excused && log.date >= windowStart && log.date <= today)
      aside.set(log.excused, (aside.get(log.excused) ?? 0) + 1)
  }
  const asideTotal = [...aside.values()].reduce((a, b) => a + b, 0)
  const setAside = asideTotal
    ? `Set aside: ${PAUSE_KINDS.filter((k) => aside.has(k))
        .sort((a, b) => (aside.get(b) ?? 0) - (aside.get(a) ?? 0))
        .map((k) => `${PAUSE_LABEL[k]} ${aside.get(k)}`)
        .join(', ')}.`
    : null

  const unsaid = breakdown.unsaid ? `${breakdown.unsaid} not said.` : null
  const older = breakdown.older
    ? `${breakdown.older} older miss${breakdown.older === 1 ? '' : 'es'}.`
    : null

  const dayByDate = new Map(days.map((d) => [d.date, d]))
  const logByDate = new Map(logs.filter((l) => l.habitId === habit.id).map((l) => [l.date, l]))
  const strip: StripDay[] = []
  for (let i = MISS_STRIP_DAYS - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    const dayMiss = dayByDate
      .get(date)
      ?.misses.find((m) => m.kind === 'habit' && m.refId === habit.id)
    const log = logByDate.get(date)
    let state: StripState = 'none'
    if (dayMiss)
      state = isBucketMiss(dayMiss)
        ? missPicks(dayMiss)[0]!.bucket
        : isUnsaidMiss(dayMiss)
          ? 'unsaid'
          : 'older'
    else if (log?.completed) state = 'done'
    else if (log?.excused || dayByDate.get(date)?.paused) state = 'set_aside'
    strip.push({ date, state })
  }

  return {
    total: breakdown.total,
    counted: breakdown.counted,
    lead,
    topBucket: top?.bucket ?? null,
    rows,
    alsoLines,
    setAside,
    unsaid,
    older,
    strip,
  }
}
