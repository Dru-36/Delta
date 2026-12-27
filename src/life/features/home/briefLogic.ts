/**
 * Morning brief logic
 * -------------------
 * The small sums behind the brief's three steps, kept apart from the screen
 * so they can be tested. The spend line starts at the month's pace (what is
 * left ÷ days left); Tight and Loose are that pace a fifth lower or higher,
 * in whole ₹100s. Loose never goes past what is left this month.
 */

import { PAUSE_LABEL, type DayRecord } from '../../data/dayRules'

/** ₹100, in paise: one tap of − or +, and the rounding for Tight and Loose. */
export const LINE_STEP_PAISE = 10000

export interface LinePresets {
  tight: number
  normal: number
  loose: number
}

export function linePresets(perDayPaise: number, remainingPaise: number): LinePresets {
  const normal = Math.max(0, perDayPaise)
  const tight = Math.floor((normal * 0.8) / LINE_STEP_PAISE) * LINE_STEP_PAISE
  const loose = Math.min(
    Math.max(0, remainingPaise),
    Math.ceil((normal * 1.2) / LINE_STEP_PAISE) * LINE_STEP_PAISE,
  )
  return { tight, normal, loose: Math.max(normal, loose) }
}

/** One − or + tap, kept between nothing and what is left this month. */
export function stepLine(linePaise: number, direction: -1 | 1, remainingPaise: number): number {
  return Math.min(Math.max(0, remainingPaise), Math.max(0, linePaise + direction * LINE_STEP_PAISE))
}

/** What each later day gets if today takes this line; null on the month's last day. */
export function restPerDay(
  remainingPaise: number,
  daysLeft: number,
  linePaise: number,
): number | null {
  if (daysLeft <= 1) return null
  return Math.max(0, Math.floor((remainingPaise - linePaise) / (daysLeft - 1)))
}

export interface YesterdayNote {
  text: string
  tone: 'won' | 'lost' | 'paused'
}

/** The chip under "Good morning.": nothing until yesterday has a result. */
export function yesterdayNote(
  row: Pick<DayRecord, 'verdict' | 'paused'> | null | undefined,
  run: number,
): YesterdayNote | null {
  if (!row) return null
  if (row.paused)
    return {
      text: `Yesterday was a ${PAUSE_LABEL[row.paused].toLowerCase()} day · streak ${run}`,
      tone: 'paused',
    }
  if (row.verdict === 'won') return { text: `Yesterday won · streak ${run}`, tone: 'won' }
  if (row.verdict === 'lost')
    return { text: 'Yesterday lost · a new run starts today', tone: 'lost' }
  return null
}
