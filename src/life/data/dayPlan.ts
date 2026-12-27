/**
 * Day plan — pure functions, no database.
 *
 * A plan is a set of time blocks on one date, laid on an hourly timeline
 * between the day's start and end hour. Blocks snap to 15 minutes, never
 * overlap and never leave the window. A block is editable until its own
 * date begins; after that it can only be marked done in that night's review.
 *
 * Habits join the plan as non-negotiables: every daily or certain-days habit
 * due that date counts whether or not it was given a time, and a times-per-
 * week or -month habit counts only on a day it was placed on.
 *
 * A check-in habit puts one block per check-in on the timeline: at its
 * default time, or where a saved block for that check-in moved it. It is
 * still one habit and one commitment; only its blocks are many.
 */

import { CHECKIN_BLOCK_MINUTES, habitCheckins, isCheckinHabit } from '../features/habits/checkins'
import { habitStartDate, indexLogsByDate, isDueOnDate } from '../features/habits/habitMetrics'
import type { CheckinState, Habit, HabitCheckin, HabitLog } from '../features/habits/types'

export const SLOT_MINUTES = 15
export const DEFAULT_BLOCK_MINUTES = 60

export interface DayWindow {
  /** Hour the timeline starts, 0–23. */
  startHour: number
  /** Hour the timeline ends, 1–24 (24 is midnight). */
  endHour: number
}

export const DEFAULT_DAY_WINDOW: DayWindow = { startHour: 6, endHour: 23 }

export interface DayBlock {
  id?: string
  /** YYYY-MM-DD, local, matching days.date. */
  date: string
  /** HH:mm, local, on a 15-minute step. */
  start: string
  /** Duration in minutes, at least 15. */
  minutes: number
  /** Placeholder text, or the habit name at plan time. */
  title: string
  /** Set means a habit block (Slice 2). */
  habitId?: string
  /** With habitId: the block is that check-in habit's check-in on this date. */
  checkinId?: string
  /** Placeholders only, marked in the night's review. */
  done?: boolean
  sample?: boolean
}

/** "07:30" → 450. */
export function toMinutes(hhmm: string): number {
  // A missing part stays NaN, as undefined * 60 + ... did before.
  const [h = NaN, m = NaN] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** 450 → "07:30". */
export function toHHMM(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Nearest 15-minute step. */
export function snap(minutes: number): number {
  return Math.round(minutes / SLOT_MINUTES) * SLOT_MINUTES
}

export function blockStart(block: Pick<DayBlock, 'start'>): number {
  return toMinutes(block.start)
}

export function blockEnd(block: Pick<DayBlock, 'start' | 'minutes'>): number {
  return toMinutes(block.start) + block.minutes
}

/** Touching blocks (one ends as the next starts) do not overlap. */
export function overlaps(
  a: Pick<DayBlock, 'start' | 'minutes'>,
  b: Pick<DayBlock, 'start' | 'minutes'>,
): boolean {
  return blockStart(a) < blockEnd(b) && blockStart(b) < blockEnd(a)
}

/** The same check-in's block, saved or default. */
function sameCheckin(a: DayBlock, b: DayBlock): boolean {
  return Boolean(a.checkinId && a.checkinId === b.checkinId && a.habitId === b.habitId)
}

/** The first other block this one would sit on, ignoring itself. */
export function findConflict<T extends DayBlock>(block: DayBlock, others: T[]): T | undefined {
  const isSelf = (other: T) =>
    other === block || (block.id != null && other.id === block.id) || sameCheckin(block, other)
  return others.find((other) => !isSelf(other) && overlaps(block, other))
}

export function windowMinutes(window: DayWindow): number {
  return (window.endHour - window.startHour) * 60
}

export function fitsWindow(block: Pick<DayBlock, 'start' | 'minutes'>, window: DayWindow): boolean {
  return blockStart(block) >= window.startHour * 60 && blockEnd(block) <= window.endHour * 60
}

/**
 * Blocks on a date can change only before that date begins, or, on today,
 * until the day is started (the morning brief shapes an unplanned day).
 */
export function isPlanLocked(date: string, today: string, started = true): boolean {
  return date < today || (date === today && started)
}

/** Why a block can't be saved, or null when it can. */
export function blockProblem(
  block: DayBlock,
  others: DayBlock[],
  window: DayWindow,
): string | null {
  if (!block.title.trim()) return 'Name the block.'
  const start = blockStart(block)
  if (start % SLOT_MINUTES !== 0 || block.minutes % SLOT_MINUTES !== 0)
    return 'Use 15-minute steps.'
  if (block.minutes < SLOT_MINUTES) return 'A block is at least 15 minutes.'
  if (!fitsWindow(block, window))
    return `Keep it between ${toHHMM(window.startHour * 60)} and ${toHHMM(window.endHour * 60)}.`
  const conflict = findConflict(block, others)
  if (conflict)
    return `That overlaps ${conflict.title.trim() || 'another block'} (${conflict.start}).`
  return null
}

/**
 * The longest block that fits from `start`, up to `wanted` minutes: it stops
 * at the next block or the end of the window. 0 means the slot is taken.
 */
export function roomAt(
  start: number,
  others: DayBlock[],
  window: DayWindow,
  wanted = DEFAULT_BLOCK_MINUTES,
): number {
  if (start < window.startHour * 60) return 0
  if (others.some((other) => blockStart(other) <= start && start < blockEnd(other))) return 0
  const next = others.map(blockStart).filter((value) => value > start)
  const limit = Math.min(window.endHour * 60, ...next)
  return Math.max(0, Math.min(wanted, limit - start))
}

export function sortBlocks<T extends Pick<DayBlock, 'start'>>(blocks: T[]): T[] {
  return [...blocks].sort((a, b) => blockStart(a) - blockStart(b))
}

export function plannedMinutes(blocks: Pick<DayBlock, 'minutes'>[]): number {
  return blocks.reduce((sum, block) => sum + block.minutes, 0)
}

/** 90 → "1 h 30 min", 60 → "1 h", 45 → "45 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}

/** "11 h planned of 17 h"; halves and quarters show as decimals. */
export function plannedSummary(blocks: Pick<DayBlock, 'minutes'>[], window: DayWindow): string {
  const hours = (minutes: number) => `${Number((minutes / 60).toFixed(2))} h`
  return `${hours(plannedMinutes(blocks))} planned of ${hours(windowMinutes(window))}`
}

export function isQuotaHabit(habit: Pick<Habit, 'frequency'>): boolean {
  return habit.frequency.type === 'times_per_week' || habit.frequency.type === 'times_per_month'
}

/** One check-in of a check-in habit as a day's plan sees it. */
export interface PlanCheckin {
  checkin: HabitCheckin
  /** Its block that day: the saved one if moved, else a default with no id. */
  block: DayBlock
  /** A saved block for this check-in on this date. */
  moved: boolean
  /** Undefined: not logged yet. */
  state?: CheckinState
}

/** Where a check-in sits by default: its time, half an hour, never past midnight. */
export function defaultCheckinBlock(habit: Habit, checkin: HabitCheckin, date: string): DayBlock {
  const start = toMinutes(checkin.time)
  return {
    date,
    start: checkin.time,
    minutes: Math.max(SLOT_MINUTES, Math.min(CHECKIN_BLOCK_MINUTES, 24 * 60 - start)),
    title: `${habit.name} · ${checkin.label}`,
    habitId: habit.id,
    checkinId: checkin.id,
  }
}

/** A habit's saved blocks that belong to one of its current check-ins. */
function storedCheckinBlocks(habit: Habit, blocks: DayBlock[]): DayBlock[] {
  const ids = new Set(habitCheckins(habit).map((checkin) => checkin.id))
  return blocks.filter(
    (row) => row.habitId === habit.id && row.checkinId != null && ids.has(row.checkinId),
  )
}

/**
 * Each check-in's block on `date`, in time order: the saved block when it
 * was moved, otherwise its default. `blocks` are that date's saved blocks.
 */
export function checkinPlacements(
  habit: Habit,
  date: string,
  blocks: DayBlock[],
  log?: HabitLog,
): PlanCheckin[] {
  const stored = storedCheckinBlocks(habit, blocks)
  const placed = habitCheckins(habit).map((checkin) => {
    const saved = stored.find((row) => row.checkinId === checkin.id)
    const state = log?.checkins?.[checkin.id]
    return {
      checkin,
      block: saved ?? defaultCheckinBlock(habit, checkin, date),
      moved: Boolean(saved),
      state,
    }
  })
  return placed.sort((a, b) => blockStart(a.block) - blockStart(b.block))
}

/** An unsaved default check-in block (it has no id until moved). */
export function isDefaultCheckinBlock(block: DayBlock): boolean {
  return block.id == null && block.checkinId != null
}

/** A key that is stable for every block shown, saved or default. */
export function blockKey(block: DayBlock): string {
  if (block.id != null) return block.id
  if (block.checkinId) return `checkin-${block.habitId}-${block.checkinId}`
  return `new-${block.date}-${block.start}`
}

/** One habit as a day's plan sees it. */
export interface PlanHabit {
  habit: Habit
  /** Its block on the timeline, once given a time. Check-in habits: the earliest check-in's. */
  block?: DayBlock
  /** Check-in habits only, once on the timeline: every check-in with its block. */
  checkins?: PlanCheckin[]
  /** A non-negotiable that decides the day. */
  counts: boolean
  /** Times per week or month: counts only once placed. */
  quota: boolean
  /** Set aside that day (rest, sick, travel): shown, never counted. */
  excused: boolean
  done: boolean
}

/**
 * The habits a date's plan holds or can hold: due daily and certain-days
 * habits (counted, placed or not), quota habits that are due or placed
 * (counted once placed), and set-aside habits (never counted). Habits that
 * are archived by, or start after, the date are left out with their blocks.
 * A check-in habit is one row (one commitment) carrying all its check-ins;
 * a times-per-week one is placed once any of its check-ins has a saved block.
 */
export function planHabits(
  habits: Habit[],
  logs: HabitLog[],
  date: string,
  blocks: DayBlock[],
): PlanHabit[] {
  const result: PlanHabit[] = []
  const ordered = [...habits].sort(
    (a, b) => a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id)),
  )
  for (const habit of ordered) {
    if (habit.id == null) continue
    if (habit.archivedAt && date >= habit.archivedAt.slice(0, 10)) continue
    if (date < habitStartDate(habit)) continue
    const logsByDate = indexLogsByDate(logs.filter((log) => log.habitId === habit.id))
    const log = logsByDate.get(date)
    const quota = isQuotaHabit(habit)
    const checkinKind = isCheckinHabit(habit)
    // A check-in habit's day is placed by default unless it is a quota habit not yet committed.
    const checkins =
      checkinKind && (!quota || storedCheckinBlocks(habit, blocks).length > 0)
        ? checkinPlacements(habit, date, blocks, log)
        : undefined
    const block = checkinKind
      ? checkins?.[0]?.block
      : blocks.find((row) => row.habitId === habit.id && !row.checkinId)
    const excused = Boolean(log?.excused)
    const due = isDueOnDate(habit, date, logsByDate)
    const counts = !excused && (quota ? Boolean(block) : due)
    if (!counts && !excused && !(quota && due)) continue
    result.push({
      habit,
      block,
      ...(checkins ? { checkins } : {}),
      counts,
      quota,
      excused,
      done: Boolean(log?.completed),
    })
  }
  return result
}

/**
 * The blocks to show, in time order: placeholders, habit blocks whose habit
 * is still on the plan, and each check-in's block (saved or default).
 */
export function visibleBlocks(blocks: DayBlock[], onPlan: PlanHabit[]): DayBlock[] {
  const ids = new Set(onPlan.filter((row) => !isCheckinHabit(row.habit)).map((row) => row.habit.id))
  const shown = blocks.filter(
    (block) => !block.habitId || (!block.checkinId && ids.has(block.habitId)),
  )
  const checkinBlocks = onPlan.flatMap((row) => (row.checkins ?? []).map((item) => item.block))
  if (checkinBlocks.length === 0) return shown
  return sortBlocks([...shown, ...checkinBlocks])
}

/** Default check-in blocks a date's saved blocks don't cover: overlap checks need them too. */
export function defaultCheckinBlocks(onPlan: PlanHabit[]): DayBlock[] {
  return onPlan.flatMap((row) =>
    (row.checkins ?? []).filter((item) => !item.moved).map((item) => item.block),
  )
}

/** What a block reads as: "Clean diet · Lunch" for a check-in, the habit's name, or its title. */
export function planBlockTitle(block: DayBlock, onPlan: PlanHabit[]): string {
  const row = block.habitId ? onPlan.find((item) => item.habit.id === block.habitId) : undefined
  if (!row) return block.title
  if (block.checkinId) {
    const checkin = row.checkins?.find((item) => item.checkin.id === block.checkinId)?.checkin
    return checkin ? `${row.habit.name} · ${checkin.label}` : block.title
  }
  return row.habit.name
}

/** One review row per check-in: what the night's review asks about a check-in habit. */
export interface ReviewCheckinRow {
  key: string
  plan: PlanHabit
  checkin: HabitCheckin
  block: DayBlock
  state?: CheckinState
}

/**
 * Check-in habits the day counts, split into one row per check-in in time
 * order. The habit is still one commitment: count `plan.done` once.
 */
export function reviewCheckinRows(onPlan: PlanHabit[]): ReviewCheckinRow[] {
  return onPlan
    .filter((row) => row.counts && row.checkins)
    .flatMap((row) =>
      (row.checkins ?? []).map((item) => ({
        key: `checkin-${row.habit.id}-${item.checkin.id}`,
        plan: row,
        checkin: item.checkin,
        block: item.block,
        state: item.state,
      })),
    )
}

/** Habits placed on a day's timeline that make it count as planned, even without the plan step saved. */
export const PLANNED_HABITS_MIN = 2

/**
 * Whether a day is planned: its plan was saved (morning brief or plan step: `planAt`), or at least
 * PLANNED_HABITS_MIN different habits are placed on its timeline. A check-in habit placed several
 * times counts once; placeholder blocks ("Deep work") don't count.
 */
export function isDayPlanned(
  planAt: string | null | undefined,
  blocks: Pick<DayBlock, 'habitId'>[],
): boolean {
  if (planAt) return true
  return new Set(blocks.map((block) => block.habitId).filter(Boolean)).size >= PLANNED_HABITS_MIN
}
