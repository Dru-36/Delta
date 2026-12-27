/**
 * Live reads and the weekly review for the Record tab. useRecord reads the day verdicts, finished
 * workouts, sleep, weight, spend and steps once and hands back the pure scorecard (recordScore.ts)
 * for a range, the "why days were lost" breakdown and the list of days. The weekly review is
 * saved as one life_review row per week, the same id on every device.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { v5 as uuidv5 } from 'uuid'
import { toLocalDate } from '../../domain/dates'
import type { LifeReview } from '../../db/types'
import type { DayRecord, WeekReviewRow } from '../data/dayRules'
import { addDays, weekStartSunday } from '../features/habits/habitMetrics'
import { spendDelta } from '../features/finance/ledger'
import { lostDayMisses, recordBreakdown, type RecordBreakdown } from '../features/home/recordMath'
import { reviewFromRow, transactionFromRow } from '../rows'
import {
  rangeFor,
  scorecard,
  wonOfScored,
  inRange,
  type RangeKind,
  type RecordInputs,
  type Tile,
} from './recordScore'
import { allDays, isLive, liveRows, lifeDb, lifeRepo } from './store'

export type Adjustment = NonNullable<WeekReviewRow['adjustment']>

export const ADJUSTMENTS: Array<{ value: Adjustment; label: string; hint: string }> = [
  { value: 'add', label: 'Add a habit', hint: 'You have room for one more.' },
  { value: 'drop', label: 'Drop a habit', hint: 'One is not earning its place.' },
  { value: 'shrink', label: 'Shrink a habit', hint: 'Make one smaller so it holds on bad days.' },
  { value: 'reschedule', label: 'Reschedule a habit', hint: 'Move one to days it fits.' },
  { value: 'skip', label: 'Change nothing', hint: 'The week was fine as it ran.' },
]

/** Same namespace the other life rows use, so a review has one id on every device. */
const NAMESPACE = '6d2f4c1e-8a3b-4e7d-9f10-5b7c2a9e4d38'
export const reviewId = (kind: string, periodKey: string) =>
  uuidv5(`lifereview:${kind}:${periodKey}`, NAMESPACE)

/** The week a review is about: the last whole Sunday to Saturday week. Its key is the Sunday. */
export function reviewWeek(today: string): { key: string; from: string; to: string } {
  const from = addDays(weekStartSunday(today), -7)
  return { key: from, from, to: addDays(from, 6) }
}

/** Everything the Record tab reads, with whole day rows (runs need `unscored`). */
export type RecordData = Omit<RecordInputs, 'days'> & { days: DayRecord[] }

export interface RecordView {
  tiles: Tile[]
  /** The rows behind the tiles, for the sparklines, the headline and the year in pixels. */
  data: RecordData
  breakdown: RecordBreakdown
  /** Days in the range with a verdict or a pause, newest first. */
  days: DayRecord[]
  /** Won and lost days in the range, for the "why" caption. */
  lost: number
  /** The week the review is about, with its figures. */
  review: {
    key: string
    from: string
    to: string
    won: number
    scored: number
    workouts: number
    topReason: string | null
    done: WeekReviewRow | null
  }
  reviews: WeekReviewRow[]
}

async function loadInputs(): Promise<RecordData> {
  const db = lifeDb()
  const [days, sessions, health, logs, txRows] = await Promise.all([
    allDays(),
    db.workout_session.toArray(),
    db.health_day.toArray(),
    db.day_log.toArray(),
    liveRows('money_transaction'),
  ])
  const sleep: RecordInputs['sleep'] = []
  const steps: RecordInputs['steps'] = []
  const weights = new Map<string, number>()
  for (const row of logs) {
    if (isLive(row) && row.weight_kg !== null) weights.set(row.date, row.weight_kg)
  }
  for (const row of health) {
    if (!isLive(row)) continue
    if (row.sleep_minutes_asleep) sleep.push({ date: row.date, minutes: row.sleep_minutes_asleep })
    if (row.steps) steps.push({ date: row.date, steps: row.steps })
    // A scale reading beats a typed one for the same day.
    if (row.scale_weight_kg !== null && row.scale_weight_kg !== undefined) {
      weights.set(row.date, row.scale_weight_kg)
    }
  }
  const spendByDate = new Map<string, number>()
  for (const row of txRows) {
    const delta = spendDelta(transactionFromRow(row))
    if (delta !== 0) spendByDate.set(row.date, (spendByDate.get(row.date) ?? 0) + delta)
  }
  return {
    days,
    workouts: sessions
      .filter((s) => isLive(s) && s.finished_at !== null)
      .map((s) => toLocalDate(new Date(s.started_at))),
    sleep,
    weights: [...weights].map(([date, kg]) => ({ date, kg })),
    spend: [...spendByDate].map(([date, paise]) => ({ date, paise })),
    steps,
  }
}

export async function listReviews(): Promise<WeekReviewRow[]> {
  return (await liveRows('life_review'))
    .map(reviewFromRow)
    .sort((a, b) => b.periodKey.localeCompare(a.periodKey))
}

/** The Record tab's numbers for a range, live. Undefined until the first read. */
export function useRecord(kind: RangeKind, today: string): RecordView | undefined {
  return useLiveQuery(async () => {
    const [inputs, reviews] = await Promise.all([loadInputs(), listReviews()])
    const { current, previous } = rangeFor(kind, today)
    const days = inputs.days
      .filter((day) => inRange(day.date, current) && (day.verdict || day.paused))
      .sort((a, b) => b.date.localeCompare(a.date))
    const week = reviewWeek(today)
    const weekRange = { from: week.from, to: week.to }
    const weekDays = inputs.days.filter((day) => inRange(day.date, weekRange))
    const weekBreakdown = recordBreakdown(lostDayMisses(weekDays))
    const top = weekBreakdown.buckets[0]
    const { won, scored } = wonOfScored(inputs.days, weekRange)
    return {
      tiles: scorecard(inputs, current, previous),
      data: inputs,
      breakdown: recordBreakdown(lostDayMisses(days)),
      days,
      lost: days.filter((day) => day.verdict === 'lost' && !day.paused).length,
      review: {
        ...week,
        won,
        scored,
        workouts: inputs.workouts.filter((d) => inRange(d, weekRange)).length,
        topReason: top ? top.bucket : null,
        done: reviews.find((r) => r.kind === 'week' && r.periodKey === week.key) ?? null,
      },
      reviews,
    }
  }, [kind, today])
}

/** Saves the weekly review: one row per week, so saving again changes the choice. */
export async function saveWeekReview(periodKey: string, adjustment: Adjustment): Promise<void> {
  const repo = lifeRepo()
  const id = reviewId('week', periodKey)
  // A row brought over from Arc may have another id: find the week by its key.
  const rows = await lifeDb().life_review.toArray()
  const existing = rows.find((r) => r.kind === 'week' && r.period_key === periodKey)
  const fields: Partial<LifeReview> = {
    kind: 'week',
    period_key: periodKey,
    completed_at: new Date().toISOString(),
    adjustment,
    sample: false,
  }
  await repo.transact(async () => {
    if (existing) {
      if (existing.deleted_at) await repo.restore('life_review', existing.id)
      await repo.update('life_review', existing.id, fields)
    } else {
      await repo.insert('life_review', {
        id,
        kind: 'week',
        period_key: periodKey,
        completed_at: fields.completed_at as string,
        adjustment,
        sample: false,
      })
    }
  })
}
