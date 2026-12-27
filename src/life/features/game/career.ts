/**
 * Career, run milestones and the season calendar: pure functions over day records. A won day is one
 * the existing day rule stamped won (dayRules.ts); paused and unscored days neither count nor break
 * anything, exactly as they do for the won-day run.
 */
import type { DayRecord } from '../../data/dayRules'
import { isInGrace } from '../../data/dayRules'
import { RANK_THRESHOLDS, RUN_MILESTONES } from './config'
import { monthDates } from './dates'

type Day = Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>

/** Every won day ever. Only grows: a won day's verdict is final once its grace closes. */
export function careerWins(days: Day[]): number {
  return days.filter((d) => d.verdict === 'won' && !d.paused).length
}

export interface Rank {
  /** 0-based step on the ladder (RANK_THRESHOLDS). */
  index: number
  /** Won days the next step needs, or null at the top. */
  nextAt: number | null
  /** Won days still to go to the next step (0 at the top). */
  toNext: number
  /** Share of the way from this step to the next, 0..1 (1 at the top). */
  progress: number
}

/** The ladder step a career of `wins` won days has reached. */
export function rankFor(wins: number): Rank {
  let index = 0
  RANK_THRESHOLDS.forEach((at, i) => {
    if (wins >= at) index = i
  })
  const at = RANK_THRESHOLDS[index] ?? 0
  const nextAt = RANK_THRESHOLDS[index + 1] ?? null
  if (nextAt === null) return { index, nextAt, toNext: 0, progress: 1 }
  return {
    index,
    nextAt,
    toNext: nextAt - wins,
    progress: Math.max(0, Math.min(1, (wins - at) / (nextAt - at))),
  }
}

/** The milestone a run has just reached (the run equals it), else null. */
export function milestoneAt(run: number): number | null {
  return (RUN_MILESTONES as readonly number[]).includes(run) ? run : null
}

/** The next milestone above a run, or null past the last. */
export function nextMilestone(run: number): number | null {
  return RUN_MILESTONES.find((m) => m > run) ?? null
}

export interface Belt {
  at: number
  /** Earned: the best run ever reached it. */
  earned: boolean
}

/** Each run milestone, earned once the best run reached it. */
export function belts(bestRun: number): Belt[] {
  return RUN_MILESTONES.map((at) => ({ at, earned: bestRun >= at }))
}

export type SeasonCell = 'won' | 'lost' | 'rest' | 'open' | 'today' | 'future'

export interface SeasonDay {
  date: string
  cell: SeasonCell
}

/**
 * The month holding `today`, day by day: won (a KO), lost (on points), rest (paused or nothing due),
 * open (no verdict yet: still in grace, or never recorded), today and days still to come. Today shows
 * as won once it is won.
 */
export function season(
  days: Day[],
  today: string,
): { days: SeasonDay[]; won: number; lost: number } {
  const byDate = new Map(days.map((d) => [d.date, d]))
  let won = 0
  let lost = 0
  const out = monthDates(today).map((date): SeasonDay => {
    const row = byDate.get(date)
    if (date > today) return { date, cell: 'future' }
    if (row?.paused || row?.unscored) return { date, cell: 'rest' }
    if (row?.verdict === 'won') {
      won += 1
      return { date, cell: 'won' }
    }
    if (row?.verdict === 'lost') {
      lost += 1
      return { date, cell: 'lost' }
    }
    if (date === today) return { date, cell: 'today' }
    return { date, cell: 'open' }
  })
  return { days: out, won, lost }
}

/**
 * The latest day before today with a verdict, if it was lost and is recent (yesterday or still in
 * the grace window): the comeback moment.
 */
export function recentLoss(days: Day[], today: string): Day | null {
  const scored = days
    .filter((d) => d.date < today && (d.verdict === 'won' || d.verdict === 'lost') && !d.paused)
    .sort((a, b) => b.date.localeCompare(a.date))
  const last = scored[0]
  if (!last || last.verdict !== 'lost') return null
  return isInGrace(last.date, today) ? last : null
}
