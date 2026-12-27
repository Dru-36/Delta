/**
 * Today's plan as one list (no database)
 * --------------------------------------
 * Written non-negotiables and habits with no time come first ("Any time"),
 * then the day's blocks in time order: habit blocks and placeholders alike.
 * Now / Next reads the same blocks against the time now.
 *
 * A check-in habit is one row by default (at its earliest check-in, with
 * `checkins` listing them all); `splitCheckins` gives one row per check-in.
 */

import type { NonNegotiable } from '../../data/dayRules'
import {
  blockEnd,
  blockStart,
  sortBlocks,
  type DayBlock,
  type PlanCheckin,
  type PlanHabit,
} from '../../data/dayPlan'
import type { TodayHabitStatus } from '../habits/types'

export type AgendaItem =
  | { kind: 'item'; key: string; item: NonNegotiable }
  | {
      kind: 'habit'
      key: string
      status: TodayHabitStatus
      block?: DayBlock
      optional: boolean
      /** Split check-in rows: the one check-in this row is. */
      checkin?: PlanCheckin
      /** Grouped check-in row: all the habit's check-ins that day. */
      checkins?: PlanCheckin[]
    }
  | { kind: 'block'; key: string; block: DayBlock }

export function buildAgenda(args: {
  items: NonNegotiable[]
  statuses: TodayHabitStatus[]
  onPlan: PlanHabit[]
  blocks: DayBlock[]
  /** One row per check-in instead of one per check-in habit. */
  splitCheckins?: boolean
}): { anytime: AgendaItem[]; timed: AgendaItem[] } {
  const anytime: AgendaItem[] = args.items.map((item) => ({
    kind: 'item',
    key: `item-${item.id}`,
    item,
  }))
  const timed: AgendaItem[] = []
  const habitIds = new Set<string>()
  for (const status of args.statuses) {
    const id = status.habit.id
    if (!id) continue
    habitIds.add(id)
    const plan = args.onPlan.find((row) => row.habit.id === id)
    const block = plan?.block
    // A times-per-week habit not placed today can still be done; it just doesn't count.
    const optional = !plan?.counts
    if (plan?.checkins && args.splitCheckins) {
      for (const checkin of plan.checkins) {
        timed.push({
          kind: 'habit',
          key: `habit-${id}-${checkin.checkin.id}`,
          status,
          block: checkin.block,
          optional,
          checkin,
        })
      }
      continue
    }
    const entry: AgendaItem = {
      kind: 'habit',
      key: `habit-${id}`,
      status,
      block,
      optional,
      ...(plan?.checkins ? { checkins: plan.checkins } : {}),
    }
    ;(block ? timed : anytime).push(entry)
  }
  for (const block of args.blocks) {
    if (block.habitId || !block.id) continue
    timed.push({ kind: 'block', key: `block-${block.id}`, block })
  }
  const startOf = (entry: AgendaItem) =>
    entry.kind === 'block'
      ? blockStart(entry.block)
      : entry.kind === 'habit' && entry.block
        ? blockStart(entry.block)
        : 0
  timed.sort((a, b) => startOf(a) - startOf(b))
  return { anytime, timed }
}

export interface NowNext {
  now?: { block: DayBlock; minutesLeft: number; progress: number }
  next?: DayBlock
}

/** The block under way at `minute` (minutes since midnight), and the next one to start. */
export function nowNext(blocks: DayBlock[], minute: number): NowNext {
  const ordered = sortBlocks(blocks)
  const current = ordered.find((block) => blockStart(block) <= minute && minute < blockEnd(block))
  const next = ordered.find((block) => blockStart(block) > minute)
  return {
    now: current
      ? {
          block: current,
          minutesLeft: blockEnd(current) - minute,
          progress: (minute - blockStart(current)) / current.minutes,
        }
      : undefined,
    next,
  }
}
