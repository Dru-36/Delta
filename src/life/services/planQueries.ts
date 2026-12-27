/**
 * Live reads for the plan screens (kept apart from queries.ts, which other screens share).
 * useBlocks: a date's blocks as the timeline shows them, in time order: placeholders, habit blocks
 * whose habit is on the plan, and each check-in's block (saved or default), with the day's window
 * and the habits behind them. useNowNext: the block under way and the next one at a given minute.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import {
  planHabits,
  visibleBlocks,
  type DayBlock,
  type DayWindow,
  type PlanHabit,
} from '../data/dayPlan'
import { nowNext, type NowNext } from '../features/home/todayAgenda'
import { blocksOn, dayWindow } from './plan'
import { allHabits, allLogs, getDay } from './store'

export interface PlanDay {
  date: string
  /** Blocks to draw, in time order (saved placeholders and habit blocks, check-in blocks). */
  blocks: DayBlock[]
  /** The date's saved blocks only. */
  saved: DayBlock[]
  /** The habits the day's plan holds, placed or not. */
  onPlan: PlanHabit[]
  window: DayWindow
  /** The day has a saved plan (Start the day, or a coming day with blocks). */
  started: boolean
}

/** Reads one date's plan: everything the timeline draws. */
export async function readPlanDay(date: string): Promise<PlanDay> {
  const [saved, habits, logs, window, day] = await Promise.all([
    blocksOn(date),
    allHabits(),
    allLogs(),
    dayWindow(),
    getDay(date),
  ])
  const onPlan = planHabits(habits, logs, date, saved)
  return {
    date,
    blocks: visibleBlocks(saved, onPlan),
    saved,
    onPlan,
    window,
    started: Boolean(day?.planAt),
  }
}

/** A date's plan, live. Undefined until the first read. */
export function useBlocks(date: string): PlanDay | undefined {
  return useLiveQuery(() => readPlanDay(date), [date])
}

/**
 * The block under way at `minute` (minutes since midnight) and the next one to start, from a
 * date's plan, with how many blocks the date shows (0 means the card has nothing to say).
 */
export function useNowNext(
  date: string,
  minute: number,
): (NowNext & { onPlan: PlanHabit[]; count: number }) | undefined {
  const plan = useBlocks(date)
  if (!plan) return undefined
  return { ...nowNext(plan.blocks, minute), onPlan: plan.onPlan, count: plan.blocks.length }
}
