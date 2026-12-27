/**
 * Day store: counting a day's habits and re-scoring it after a late change. Kept apart from days.ts
 * so habits.ts can re-score a day after every log without an import cycle (days.ts imports
 * habits.ts for pausing). Screens use days.ts, which re-exports the public parts.
 */
import { planHabits, type DayBlock } from '../data/dayPlan'
import { GRACE_DAYS, isInGrace, rescoredVerdict, type DayMiss } from '../data/dayRules'
import type { Habit, HabitLog } from '../features/habits/types'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { autoStates, type AutoState } from './autoFacts'
import { allBlocks, allHabits, allLogs, getDay, saveDay } from './store'

export interface HabitScore {
  due: number
  done: number
  doneIds: Set<string>
  /** Counted auto habits not done that settled as missed. */
  autoMissed: number
  /** Counted auto habits not done, still waiting on data. */
  autoWaiting: number
  /** Counted, not done and the owner's to decide (manual habits, or auto ones set by a tap). */
  toDecide: number
  /** Each counted habit not done, with where it stands. */
  open: Map<string, AutoState | 'manual'>
}

/**
 * How many habits a date committed to, and how many were done, from already-loaded rows.
 * `auto` (from autoStates) says where unfinished auto habits stand; without it every unfinished
 * habit is the owner's to decide.
 */
export function scoreFrom(
  habits: Habit[],
  logs: HabitLog[],
  blocks: DayBlock[],
  date: string,
  auto?: Map<string, AutoState>,
): HabitScore {
  const counted = planHabits(habits, logs, date, blocks).filter((row) => row.counts)
  const done = counted.filter((row) => row.done)
  const open = new Map<string, AutoState | 'manual'>()
  let autoMissed = 0
  let autoWaiting = 0
  for (const row of counted) {
    if (row.done) continue
    const id = row.habit.id as string
    const state = auto?.get(id)
    // 'met' with no tick yet: the auto-tick engine writes it next; it is not the owner's to decide.
    if (state === 'missed') autoMissed += 1
    else if (state === 'waiting' || state === 'met') autoWaiting += 1
    open.set(id, state === 'met' ? 'waiting' : (state ?? 'manual'))
  }
  return {
    due: counted.length,
    done: done.length,
    doneIds: new Set(done.map((row) => row.habit.id as string)),
    autoMissed,
    autoWaiting,
    toDecide: counted.length - done.length - autoMissed - autoWaiting,
    open,
  }
}

/** How many habits a date committed to, how many were done, and where the rest stand. */
export async function habitScore(date: string, now: Date = new Date()): Promise<HabitScore> {
  const [habits, logs, blocks] = await Promise.all([allHabits(), allLogs(), allBlocks()])
  const auto = await autoStates(date, habits, logs, now)
  return scoreFrom(
    habits,
    logs,
    blocks.filter((block) => block.date === date),
    date,
    auto,
  )
}

export type RescoreResult = 'won' | 'lost' | 'pending' | 'unscored' | 'paused' | null

/**
 * Re-scores a day after its habits changed. Only today and days still in grace are touched; today is
 * stamped won the moment its last habit is done, and is otherwise left open until it is reviewed; older verdicts are final. A miss reason for a habit now done
 * is dropped. Returns the day's verdict afterwards ("pending" while open and incomplete), or null
 * when the day is not eligible.
 */
export async function rescoreDay(
  date: string,
  today: string = todayISODate(),
  now: Date = new Date(),
): Promise<RescoreResult> {
  const day = await getDay(date)
  if (date !== today && !isInGrace(date, today)) return null
  if (day?.paused) return 'paused'
  const score = await habitScore(date, now)
  const next = rescoredVerdict(day, score)
  if (!next) return 'paused'
  // Today with no verdict yet stays open until its last habit is done (won at once) or it is reviewed.
  if (date === today && !day?.verdict && next.verdict !== 'won')
    return next.unscored ? 'unscored' : 'pending'
  const misses: DayMiss[] = (day?.misses ?? []).filter(
    (miss) => !(miss.kind === 'habit' && score.doneIds.has(miss.refId)),
  )
  const changed =
    day?.verdict !== next.verdict ||
    Boolean(day?.unscored) !== Boolean(next.unscored) ||
    (day?.verdictReason ?? undefined) !== next.verdictReason ||
    misses.length !== (day?.misses ?? []).length
  if (changed && (day || next.verdict)) {
    await saveDay({
      ...day,
      date,
      nonNegotiables: day?.nonNegotiables ?? [],
      safeToSpendPaise: day?.safeToSpendPaise ?? 0,
      misses,
      ...next,
    })
  }
  return next.verdict ?? (next.unscored ? 'unscored' : 'pending')
}

/**
 * Re-scores every day still in grace that has a record: brings auto-stamped losses back to
 * pending, and picks up changes synced from another device.
 */
export async function rescoreOpenDays(
  today: string = todayISODate(),
  now: Date = new Date(),
): Promise<void> {
  for (let back = 1; ; back += 1) {
    const date = shiftISODate(today, -back)
    if (!isInGrace(date, today)) break
    // Only days this device already has a record for: a fresh device must not create days.
    if (await getDay(date)) await rescoreDay(date, today, now)
  }
}

/** One open day on the "Finish open days" list. */
export interface DayToFinish {
  date: string
  due: number
  done: number
  /** Habits the owner still has to decide. */
  toDecide: number
  /** Auto habits still waiting on data. */
  autoWaiting: number
  /** Already lost (an auto habit settled as missed), with manual habits still to log. */
  lost: boolean
  /** The last day of its grace window: it is stamped at 1 AM tonight. */
  closesTonight: boolean
}

/**
 * Open days with something still to decide, oldest first: each finished day in grace that is
 * pending (or lost to an auto habit with manual habits still open), with or without a day record.
 * `includeToday` adds today (after the evening window has closed).
 */
export async function daysToFinish(
  today: string = todayISODate(),
  opts: { includeToday?: boolean; now?: Date } = {},
): Promise<DayToFinish[]> {
  const out: DayToFinish[] = []
  const now = opts.now ?? new Date()
  const [habits, logs, blocks] = await Promise.all([allHabits(), allLogs(), allBlocks()])
  const first = opts.includeToday ? 0 : 1
  for (let back = GRACE_DAYS; back >= first; back -= 1) {
    const date = shiftISODate(today, -back)
    const day = await getDay(date)
    if (day?.paused || day?.unscored || day?.verdict === 'won') continue
    const lostToAuto = day?.verdict === 'lost'
    // A day lost by its review is closed; only a day lost to an auto habit keeps manual habits open.
    if (lostToAuto && day?.reviewAt) continue
    const auto = await autoStates(date, habits, logs, now)
    const score = scoreFrom(
      habits,
      logs,
      blocks.filter((block) => block.date === date),
      date,
      auto,
    )
    if (score.toDecide === 0) continue
    out.push({
      date,
      due: score.due,
      done: score.done,
      toDecide: score.toDecide,
      autoWaiting: score.autoWaiting,
      lost: lostToAuto,
      closesTonight: back === GRACE_DAYS,
    })
  }
  return out
}
