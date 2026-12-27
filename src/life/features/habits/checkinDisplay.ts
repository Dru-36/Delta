/**
 * Check-in habits on screen (no database)
 * ---------------------------------------
 * The words and shapes Today, the habit sheet, the Habits page and the
 * evening review show for a check-in habit, read from its CheckinProgress
 * (see checkins.ts). The review keeps its marks as a draft until the day is
 * closed; draftCheckinLog folds them in with the data layer's own rules.
 */

import type { PlanCheckin } from '../../data/dayPlan'
import {
  checkinCountLabel,
  habitCheckins,
  nextCheckinLog,
  recountCheckinLog,
  type CheckinProgress,
} from './checkins'
import type { CheckinState, Habit, HabitLog } from './types'

export type CheckinSegment = 'done' | 'missed' | 'open'

/** One ring segment per check-in, in time order. */
export function checkinSegments(progress: Pick<CheckinProgress, 'items'>): CheckinSegment[] {
  return progress.items.map((item) => item.state ?? 'open')
}

/** "1/3": done check-ins over all of them. */
export function checkinFraction(progress: Pick<CheckinProgress, 'done' | 'total'>): string {
  return `${progress.done}/${progress.total}`
}

/** The habit's rule: "All 3" or "At least 2 of 3". */
export function checkinRuleLabel(progress: Pick<CheckinProgress, 'required' | 'total'>): string {
  return progress.required >= progress.total
    ? `All ${progress.total}`
    : `At least ${progress.required} of ${progress.total}`
}

/** A habit row's short status: "1/3", "Done · 3/3" or "Missed · 1/3". */
export function checkinStatusMeta(progress: CheckinProgress): string {
  const fraction = checkinFraction(progress)
  if (progress.completed) return `Done · ${fraction}`
  if (progress.lost) return `Missed · ${fraction}`
  return fraction
}

/** The day in one line: "Breakfast done · Lunch now · Dinner 20:00". */
export function checkinDayLine(progress: Pick<CheckinProgress, 'items' | 'now'>): string {
  return progress.items
    .map((item) => {
      if (item.state) return `${item.checkin.label} ${item.state}`
      if (progress.now?.checkin.id === item.checkin.id) return `${item.checkin.label} now`
      return `${item.checkin.label} ${item.time}`
    })
    .join(' · ')
}

/** Where the day stands, as the check-in sheet says it. */
export function checkinPanelStatus(progress: CheckinProgress): string {
  if (progress.completed) return `Done for today · ${checkinCountLabel(progress)}`
  if (progress.lost)
    return `Missed for today · ${checkinCountLabel(progress)} done. The rest can still be logged.`
  return `${checkinCountLabel(progress)} done`
}

/** The review's line under a check-in habit: "Missed · 1 of 3 done · all 3 needed". */
export function checkinVerdictLine(progress: CheckinProgress): string {
  const rule = checkinRuleLabel(progress)
  const base = `${checkinCountLabel(progress)} done · ${rule.charAt(0).toLowerCase()}${rule.slice(1)} needed`
  if (progress.completed) return `Done · ${base}`
  if (progress.lost) return `Missed · ${base}`
  return base
}

/** Each check-in's plan time that day (check-in id → HH:mm), for checkinProgress's `times`. */
export function checkinTimes(placements: PlanCheckin[] | undefined): Record<string, string> {
  const times: Record<string, string> = {}
  for (const item of placements ?? []) times[item.checkin.id] = item.block.start
  return times
}

/** Where a check-in sits in its habit's day: "2 of 3" as numbers. */
export function checkinPosition(
  placements: PlanCheckin[] | undefined,
  checkinId: string,
): { index: number; total: number } | undefined {
  const list = placements ?? []
  const index = list.findIndex((item) => item.checkin.id === checkinId)
  return index < 0 ? undefined : { index: index + 1, total: list.length }
}

/**
 * The day's log with unsaved marks applied (null clears one), counted by
 * the data layer's rules. Marks for check-ins the habit no longer has are skipped.
 */
export function draftCheckinLog(
  habit: Habit,
  log: Pick<HabitLog, 'checkins'> | undefined,
  marks: Record<string, CheckinState | null>,
): { checkins: Record<string, CheckinState>; value: number; completed: boolean } {
  const known = new Set(habitCheckins(habit).map((checkin) => checkin.id))
  let fields = recountCheckinLog(habit, log)
  for (const [id, state] of Object.entries(marks)) {
    if (!known.has(id)) continue
    fields = nextCheckinLog(habit, fields, id, state)
  }
  return fields
}

/** The marks that differ from what is stored: what Close has to write. */
export function changedCheckins(
  log: Pick<HabitLog, 'checkins'> | undefined,
  marks: Record<string, CheckinState | null>,
): Array<[string, CheckinState | null]> {
  return Object.entries(marks).filter(([id, state]) => (log?.checkins?.[id] ?? null) !== state)
}
