/**
 * Goal pace (no database)
 * -----------------------
 * Compares where a goal stands with where it should be today if progress were
 * even from the day it was made to its deadline. Replaces Arc's 28-day
 * projection with a straight line the owner can read at a glance: the blue
 * tick on the bar is the expected percent, and the label says how far off.
 */

import { parseISODate } from '../../shared/lib/money'
import type { Goal } from './types'

export type PaceStatus = 'ahead' | 'on_pace' | 'behind' | 'no_deadline'

/** Percent points either side of the expected mark that still counts as on pace. */
export const PACE_BAND = 5
/** A goal younger than this many days is never called behind. */
export const PACE_GRACE_DAYS = 7

const DAY = 86400000

const dayNumber = (iso: string) => parseISODate(iso.slice(0, 10)).getTime() / DAY

/** Where the goal should be today, 0–100, or null when it has no deadline. */
export function expectedPercent(
  goal: Pick<Goal, 'createdAt' | 'deadline' | 'targetDate'>,
  today: string,
): number | null {
  const end = goal.deadline ?? goal.targetDate
  if (!end) return null
  const start = dayNumber(goal.createdAt)
  const total = dayNumber(end) - start
  if (total <= 0) return 100
  const elapsed = dayNumber(today) - start
  return Math.min(100, Math.max(0, (elapsed / total) * 100))
}

/** Whole days since the goal was made. */
export function ageDays(goal: Pick<Goal, 'createdAt'>, today: string): number {
  return Math.round(dayNumber(today) - dayNumber(goal.createdAt))
}

export function paceStatus(
  percent: number,
  expected: number | null,
  ageInDays = Infinity,
): PaceStatus {
  if (expected == null) return 'no_deadline'
  if (ageInDays < PACE_GRACE_DAYS) return 'on_pace'
  const delta = percent - expected
  if (delta < -PACE_BAND) return 'behind'
  if (delta > PACE_BAND) return 'ahead'
  return 'on_pace'
}
