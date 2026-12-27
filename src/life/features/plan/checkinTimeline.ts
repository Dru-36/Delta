/**
 * Check-ins on the day timeline (pure)
 * ------------------------------------
 * What DayTimeline needs to draw a check-in habit: each check-in's place in
 * the habit ("2 of 3"), how it reads to a screen reader, its state on the
 * timeline, the dotted line joining one habit's check-ins, and the one-line
 * note under the timeline.
 */

import {
  blockStart,
  defaultCheckinBlock,
  type DayBlock,
  type PlanCheckin,
  type PlanHabit,
} from '../../data/dayPlan'

export type CheckinLook = 'done' | 'missed' | 'todo'

/** One check-in of a habit on the plan, found by its block. */
export interface CheckinSpot {
  row: PlanHabit
  item: PlanCheckin
  /** 1-based position in the day's time order. */
  index: number
  total: number
}

/** The check-in a block belongs to, or undefined for any other block. */
export function checkinSpot(
  block: Pick<DayBlock, 'habitId' | 'checkinId'>,
  onPlan: PlanHabit[],
): CheckinSpot | undefined {
  if (!block.checkinId) return undefined
  const row = onPlan.find((item) => item.habit.id === block.habitId)
  const list = row?.checkins ?? []
  const at = list.findIndex((item) => item.checkin.id === block.checkinId)
  if (!row || at < 0) return undefined
  // at is a valid index: findIndex found it.
  return { row, item: list[at]!, index: at + 1, total: list.length }
}

/** Done shows deep blue; a missed one, or any not done once the day is judged, is grey. */
export function checkinLook(item: Pick<PlanCheckin, 'state'>, judged = false): CheckinLook {
  if (item.state === 'done') return 'done'
  if (item.state === 'missed' || judged) return 'missed'
  return 'todo'
}

/** "Clean diet, check-in 2 of 3, Lunch at 13:00, moved from 12:30, done". */
export function checkinAriaLabel(spot: CheckinSpot, start: string, judged = false): string {
  const parts = [
    `${spot.row.habit.name}, check-in ${spot.index} of ${spot.total}, ${spot.item.checkin.label} at ${start}`,
  ]
  if (spot.item.moved && spot.item.checkin.time !== start)
    parts.push(`moved from ${spot.item.checkin.time}`)
  const look = checkinLook(spot.item, judged)
  if (look !== 'todo') parts.push(look)
  return parts.join(', ')
}

/** "all 3 must be done", "at least 2 of 3 must be done", "it must be done". */
export function checkinRuleText(required: number, total: number): string {
  if (total <= 1) return 'it must be done'
  if (required >= total) return `all ${total} must be done`
  return `at least ${required} of ${total} must be done`
}

/** The note under the timeline for one check-in habit on the plan, or null. */
export function checkinPlanNote(
  row: PlanHabit,
  required: number,
  editable: boolean,
): string | null {
  const total = row.checkins?.length ?? 0
  if (total === 0) return null
  const placed = `${row.habit.name}: ${total} check-in${total === 1 ? '' : 's'} placed.`
  const rule = checkinRuleText(required, total)
  if (!editable) return `${placed} ${rule.charAt(0).toUpperCase()}${rule.slice(1)}.`
  return `${placed} Drag ${total === 1 ? 'it' : 'one'} to move it; ${rule}.`
}

/** A dotted line from a habit's first check-in to its last, in minutes. */
export interface CheckinLink {
  habitId: string
  from: number
  to: number
}

/**
 * One line per habit with two or more check-ins, from the first check-in's
 * start to the last one's. `live` gives a block's current place (mid-drag).
 */
export function checkinLinks(
  onPlan: PlanHabit[],
  live: (block: DayBlock) => DayBlock = (block) => block,
): CheckinLink[] {
  const links: CheckinLink[] = []
  for (const row of onPlan) {
    const list = row.checkins ?? []
    if (list.length < 2 || row.habit.id == null) continue
    const starts = list.map((item) => blockStart(live(item.block)))
    links.push({ habitId: row.habit.id, from: Math.min(...starts), to: Math.max(...starts) })
  }
  return links
}

/** A move that lands back on the check-in's default time and length is a reset. */
export function isBackToDefault(spot: CheckinSpot, start: string, minutes: number): boolean {
  const base = defaultCheckinBlock(spot.row.habit, spot.item.checkin, spot.item.block.date)
  return start === base.start && minutes === base.minutes
}
