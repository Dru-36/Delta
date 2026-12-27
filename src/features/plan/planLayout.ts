/**
 * Plan view logic (pure, no database or React): where a block sits on the timeline, what the add
 * sheet offers, how a draft is checked, and what the Today card says about now and next.
 */
import {
  blockEnd,
  blockProblem,
  blockStart,
  DEFAULT_BLOCK_MINUTES,
  formatDuration,
  roomAt,
  SLOT_MINUTES,
  toHHMM,
  type DayBlock,
  type DayWindow,
  type PlanHabit,
} from '../../life/data/dayPlan'
import { isCheckinHabit } from '../../life/features/habits/checkins'
import type { NowNext } from '../../life/features/home/todayAgenda'
import { shiftISODate } from '../../life/shared/lib/dates'

/** Timeline scale: a 15-minute block is 30 px tall, an hour 120 px. */
export const PX_PER_MIN = 2

/** The lengths the sheet offers; a block's own length is added when it is none of these. */
export const LENGTHS = [15, 30, 45, 60, 90, 120, 180]

export function lengthOptions(current?: number): number[] {
  return current && !LENGTHS.includes(current)
    ? [...LENGTHS, current].sort((a, b) => a - b)
    : LENGTHS
}

export const lengthLabel = formatDuration

/** Every 15-minute start the window allows, as HH:mm. */
export function startOptions(window: DayWindow): string[] {
  const out: string[] = []
  for (let m = window.startHour * 60; m < window.endHour * 60; m += SLOT_MINUTES)
    out.push(toHHMM(m))
  return out
}

/** Hour lines for the timeline gutter: the window's start up to the hour before its end. */
export function hourMarks(window: DayWindow): number[] {
  const hours: number[] = []
  for (let h = window.startHour; h < window.endHour; h += 1) hours.push(h)
  return hours
}

/** Pixels from the top of the timeline and tall, for a block. */
export function blockBox(
  block: Pick<DayBlock, 'start' | 'minutes'>,
  window: DayWindow,
): { top: number; height: number } {
  return {
    top: (blockStart(block) - window.startHour * 60) * PX_PER_MIN,
    height: block.minutes * PX_PER_MIN,
  }
}

export const timelineHeight = (window: DayWindow): number =>
  (window.endHour - window.startHour) * 60 * PX_PER_MIN

/** Pixels for "now" on today's timeline, or null outside the window. */
export function nowOffset(minute: number, window: DayWindow): number | null {
  if (minute < window.startHour * 60 || minute >= window.endHour * 60) return null
  return (minute - window.startHour * 60) * PX_PER_MIN
}

/** "09:00–10:30". */
export function formatRange(block: Pick<DayBlock, 'start' | 'minutes'>): string {
  return `${block.start}–${toHHMM(blockEnd(block))}`
}

/**
 * Where a new block goes by default: the first free slot at or after `from` (minutes; the window's
 * start when absent), up to an hour long. Null when nothing is free.
 */
export function defaultSlot(
  others: DayBlock[],
  window: DayWindow,
  from?: number,
): { start: string; minutes: number } | null {
  const first = Math.max(
    window.startHour * 60,
    Math.ceil((from ?? 0) / SLOT_MINUTES) * SLOT_MINUTES,
  )
  for (let m = first; m < window.endHour * 60; m += SLOT_MINUTES) {
    const room = roomAt(m, others, window, DEFAULT_BLOCK_MINUTES)
    if (room >= SLOT_MINUTES) return { start: toHHMM(m), minutes: room }
  }
  return null
}

/** The start of the slot a tap on an empty hour opens the sheet at. */
export const hourStart = (hour: number): string => toHHMM(hour * 60)

/** Habits that can be given a time: on the plan, not set aside, not yet placed, not check-in ones. */
export function placeableHabits(onPlan: PlanHabit[]): PlanHabit[] {
  return onPlan.filter((row) => !row.excused && !row.block && !isCheckinHabit(row.habit))
}

/** Check-in habits on the plan that are not placed yet (times a week or month): added whole. */
export function commitableHabits(onPlan: PlanHabit[]): PlanHabit[] {
  return onPlan.filter((row) => !row.excused && !row.checkins && isCheckinHabit(row.habit))
}

export type BlockKind = 'checkin' | 'habit' | 'block'

export function blockKind(block: Pick<DayBlock, 'habitId' | 'checkinId'>): BlockKind {
  return block.checkinId ? 'checkin' : block.habitId ? 'habit' : 'block'
}

/** What the sheet is editing or adding. */
export interface Draft {
  title: string
  start: string
  minutes: number
}

/** Why a draft can't be saved, or null. A habit block is named by its habit, so it has a title. */
export function draftProblem(
  draft: Draft,
  base: Pick<DayBlock, 'date' | 'habitId' | 'checkinId'> & { id?: string },
  others: DayBlock[],
  window: DayWindow,
): string | null {
  const block: DayBlock = { ...base, ...draft }
  return blockProblem(block, others, window)
}

/** "Today", "Tomorrow", "Yesterday", else "Sat 7 Nov". */
export function dateLabel(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === shiftISODate(today, 1)) return 'Tomorrow'
  if (date === shiftISODate(today, -1)) return 'Yesterday'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

/** How far ahead the switcher goes. */
export const MAX_DAYS_AHEAD = 60

export function canStep(date: string, today: string, by: -1 | 1): boolean {
  const next = shiftISODate(date, by)
  return by < 0 || next <= shiftISODate(today, MAX_DAYS_AHEAD)
}

/** One row of the Today card. */
export interface MomentRow {
  tag: 'NOW' | 'NEXT'
  title: string
  /** "until 18:30 · 50 min left", "at 19:00", or what the block closes. */
  line: string
  /** The line closes a habit: drawn in the record green. */
  closes: boolean
  progress?: number
}

/** "Closes your steps habit" for a habit block whose habit is not done yet. */
export function closesLine(block: DayBlock, onPlan: PlanHabit[]): string | null {
  if (!block.habitId) return null
  const row = onPlan.find((item) => item.habit.id === block.habitId)
  if (!row || row.done || row.excused) return null
  return `Closes your ${row.habit.name} habit`
}

/** What a block is called on the card: a check-in reads "Clean diet · Lunch". */
function titleOf(block: DayBlock, onPlan: PlanHabit[]): string {
  const row = block.habitId ? onPlan.find((item) => item.habit.id === block.habitId) : undefined
  if (!row) return block.title
  if (!block.checkinId) return row.habit.name
  const checkin = row.checkins?.find((item) => item.checkin.id === block.checkinId)?.checkin
  return checkin ? `${row.habit.name} · ${checkin.label}` : block.title
}

/** The card's rows: the block under way, then the next to start. Empty when neither exists. */
export function momentRows(moment: NowNext, onPlan: PlanHabit[]): MomentRow[] {
  const rows: MomentRow[] = []
  if (moment.now) {
    const { block, minutesLeft, progress } = moment.now
    rows.push({
      tag: 'NOW',
      title: titleOf(block, onPlan),
      line: `until ${toHHMM(blockEnd(block))} · ${formatDuration(minutesLeft)} left`,
      closes: false,
      progress,
    })
  }
  if (moment.next) {
    const closes = closesLine(moment.next, onPlan)
    rows.push({
      tag: 'NEXT',
      title: titleOf(moment.next, onPlan),
      line: closes ?? `at ${moment.next.start}`,
      closes: closes != null,
    })
  }
  return rows
}
