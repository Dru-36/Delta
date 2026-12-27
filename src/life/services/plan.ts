/**
 * Day plan persistence
 * --------------------
 * Every block write goes through here, so the overlap, window and lock rules in dayPlan.ts hold
 * whichever screen made the change. Reads go by date only. Behaviour follows Arc's blockService.
 *
 * Blocks sit on 15-minute steps (add, move, resize, delete), as a placeholder or as a habit's
 * block, and placeholders can be marked done. A check-in's block is saved only once it is moved
 * off its default time, under one id per date, habit and check-in, so two devices moving the same
 * check-in update one row. Default check-in blocks are never stored, but new blocks may not land
 * on them either.
 *
 * Arc had no copy-from-yesterday, so there is none here.
 */
import { v5 as uuidv5 } from 'uuid'
import {
  blockProblem,
  blockStart,
  defaultCheckinBlock,
  defaultCheckinBlocks,
  DEFAULT_DAY_WINDOW,
  isPlanLocked,
  planHabits,
  SLOT_MINUTES,
  snap,
  sortBlocks,
  toHHMM,
  type DayBlock,
  type DayWindow,
} from '../data/dayPlan'
import { habitCheckins, isCheckinHabit } from '../features/habits/checkins'
import { blockFromRow, blockToRow } from '../rows'
import { todayISODate } from '../shared/lib/money'
import { getSettings } from './settings'
import { allHabits, allLogs, getDay, isLive, lifeDb, lifeRepo, saveDay } from './store'

const NAMESPACE = '3b8e1a54-7c92-4d0f-a6e3-9d41c5f2b870'

/** The id a check-in's moved block is saved under: the same on every device. */
export const checkinBlockId = (date: string, habitId: string, checkinId: string): string =>
  uuidv5(`planblock:${date}:${habitId}:${checkinId}`, NAMESPACE)

export function windowFromSettings(settings: {
  dayStartHour?: number
  dayEndHour?: number
}): DayWindow {
  const startHour = settings.dayStartHour ?? DEFAULT_DAY_WINDOW.startHour
  const endHour = settings.dayEndHour ?? DEFAULT_DAY_WINDOW.endHour
  return endHour > startHour ? { startHour, endHour } : DEFAULT_DAY_WINDOW
}

export async function dayWindow(): Promise<DayWindow> {
  return windowFromSettings(await getSettings())
}

/** A date's saved blocks in time order. */
export async function blocksOn(date: string): Promise<DayBlock[]> {
  const rows = await lifeDb().plan_block.where('date').equals(date).toArray()
  return sortBlocks(rows.filter(isLive).map(blockFromRow))
}

/** Today counts as started once it has a plan; the morning brief edits before that. */
async function locked(date: string, today: string): Promise<boolean> {
  const started = date === today ? Boolean((await getDay(date))?.planAt) : true
  return isPlanLocked(date, today, started)
}

const LOCKED_MESSAGE = 'This day has started; its plan is fixed.'

async function assertOpen(date: string, today: string): Promise<void> {
  if (await locked(date, today)) throw new Error(LOCKED_MESSAGE)
}

/** A coming day with blocks on its timeline counts as planned. */
export async function ensurePlanned(date: string): Promise<void> {
  await lifeRepo().transact(async () => {
    const existing = await getDay(date)
    if (existing?.planAt) return
    await saveDay({
      ...existing,
      date,
      planAt: new Date().toISOString(),
      nonNegotiables: existing?.nonNegotiables ?? [],
      safeToSpendPaise: existing?.safeToSpendPaise ?? 0,
      misses: existing?.misses ?? [],
    })
  })
}

/** A date's saved blocks plus its default check-in blocks: what a new block may not overlap. */
async function occupied(date: string, stored: DayBlock[]): Promise<DayBlock[]> {
  const habits = await allHabits()
  if (!habits.some(isCheckinHabit)) return stored
  const logs = await allLogs()
  return [...stored, ...defaultCheckinBlocks(planHabits(habits, logs, date, stored))]
}

/** A check-in block's row: checked against its habit, with its stable id and title. */
async function checkinRow(row: DayBlock, stored: DayBlock[]): Promise<DayBlock> {
  const habit = (await allHabits()).find((item) => item.id === row.habitId)
  const checkin = habit ? habitCheckins(habit).find((item) => item.id === row.checkinId) : undefined
  if (!habit?.id || !checkin) throw new Error('That check-in is no longer part of this habit.')
  const existing = stored.find(
    (other) => other.habitId === habit.id && other.checkinId === checkin.id,
  )
  return {
    ...row,
    id: existing?.id ?? checkinBlockId(row.date, habit.id, checkin.id),
    title: row.title || defaultCheckinBlock(habit, checkin, row.date).title,
  }
}

/** Writes a block row: updates the row with that id (restoring a deleted one), else inserts. */
async function putBlock(block: DayBlock): Promise<string> {
  const { id, ...columns } = blockToRow(block)
  const repo = lifeRepo()
  const existing = id ? await lifeDb().plan_block.get(id) : undefined
  if (existing) {
    if (existing.deleted_at) await repo.restore('plan_block', existing.id)
    return (await repo.update('plan_block', existing.id, columns)).id
  }
  return (await repo.insert('plan_block', { ...columns, ...(id ? { id } : {}) })).id
}

/**
 * Adds or changes a block. Throws with a sentence the screen can show.
 * A block with habitId and checkinId is that check-in's block on its date:
 * saving it (from a default, with no id) moves the check-in there.
 * @returns the saved block's id
 */
export async function saveBlock(block: DayBlock, today: string = todayISODate()): Promise<string> {
  await assertOpen(block.date, today)
  const stored = await blocksOn(block.date)
  let row: DayBlock = { ...block, title: block.title.trim() }
  if (row.checkinId) row = await checkinRow(row, stored)
  else if (row.habitId) {
    const owner = (await allHabits()).find((habit) => habit.id === row.habitId)
    // A check-in habit is placed by its check-ins, never as one block.
    if (owner && isCheckinHabit(owner)) throw new Error('Place each check-in on its own.')
  }
  const problem = blockProblem(row, await occupied(row.date, stored), await dayWindow())
  if (problem) throw new Error(problem)
  const id = await putBlock(row)
  // Today is started by the brief's "Start the day", not by its first block.
  if (row.date > today) await ensurePlanned(row.date)
  return id
}

/** A saved block by id. */
async function getBlock(id: string): Promise<DayBlock | undefined> {
  const row = await lifeDb().plan_block.get(id)
  return row && isLive(row) ? blockFromRow(row) : undefined
}

/** Removes a block and returns it, so the caller can offer Undo. */
export async function deleteBlock(
  id: string,
  today: string = todayISODate(),
): Promise<DayBlock | undefined> {
  const row = await getBlock(id)
  if (!row) return undefined
  await assertOpen(row.date, today)
  await lifeRepo().softDelete('plan_block', id)
  return row
}

/** Puts a deleted block back (Undo). Goes through saveBlock's checks. */
export async function restoreBlock(block: DayBlock, today: string = todayISODate()): Promise<void> {
  await saveBlock(block, today)
}

/** Marking happens on the day itself, in that night's review. */
export async function setBlockDone(id: string, done: boolean): Promise<void> {
  const row = await lifeDb().plan_block.get(id)
  if (!row || row.deleted_at) return
  await lifeRepo().update('plan_block', id, { done })
}

async function requireBlock(id: string): Promise<DayBlock> {
  const block = await getBlock(id)
  if (!block) throw new Error('That block is gone.')
  return block
}

/** Moves a saved block to a new start (snapped to 15 minutes), keeping its length. */
export async function moveBlock(
  id: string,
  start: string,
  today: string = todayISODate(),
): Promise<string> {
  const block = await requireBlock(id)
  return saveBlock({ ...block, start: toHHMM(snap(blockStart({ start }))) }, today)
}

/** Resizes a saved block to `minutes` (snapped to 15, at least 15), keeping its start. */
export async function resizeBlock(
  id: string,
  minutes: number,
  today: string = todayISODate(),
): Promise<string> {
  const block = await requireBlock(id)
  return saveBlock({ ...block, minutes: Math.max(SLOT_MINUTES, snap(minutes)) }, today)
}

/** Places a habit (not a check-in habit) on the timeline; the block is named after the habit. */
export async function addHabitBlock(
  args: { date: string; habitId: string; start: string; minutes: number },
  today: string = todayISODate(),
): Promise<string> {
  const habit = (await allHabits()).find((item) => item.id === args.habitId)
  if (!habit) throw new Error('Habit not found.')
  const existing = (await blocksOn(args.date)).find(
    (row) => row.habitId === habit.id && !row.checkinId,
  )
  return saveBlock(
    {
      ...(existing ?? {}),
      date: args.date,
      start: args.start,
      minutes: args.minutes,
      title: habit.name,
      habitId: habit.id,
    },
    today,
  )
}

/**
 * Moves one check-in to `start` on `date` (and resizes it when `minutes` is given; otherwise it
 * keeps its length). Returns the saved block's id.
 */
export async function saveCheckinBlock(
  date: string,
  habitId: string,
  checkinId: string,
  start: string,
  minutes?: number,
  today: string = todayISODate(),
): Promise<string> {
  const stored = (await blocksOn(date)).find(
    (row) => row.habitId === habitId && row.checkinId === checkinId,
  )
  const habit = (await allHabits()).find((item) => item.id === habitId)
  const checkin = habit ? habitCheckins(habit).find((item) => item.id === checkinId) : undefined
  if (!habit || !checkin) throw new Error('That check-in is no longer part of this habit.')
  const base = stored ?? defaultCheckinBlock(habit, checkin, date)
  return saveBlock({ ...base, start, minutes: minutes ?? base.minutes }, today)
}

/** Puts a moved check-in back at its default time (removes its saved block). */
export async function resetCheckinBlock(
  date: string,
  habitId: string,
  checkinId: string,
  today: string = todayISODate(),
): Promise<void> {
  await assertOpen(date, today)
  const rows = (await blocksOn(date)).filter(
    (row) => row.habitId === habitId && row.checkinId === checkinId,
  )
  for (const row of rows) if (row.id) await lifeRepo().softDelete('plan_block', row.id)
}

/**
 * Commits a times-per-week or -month check-in habit to `date`: every check-in not already saved
 * is saved at its default time. Nothing is saved if one of them would overlap another block.
 */
export async function commitCheckinHabit(
  date: string,
  habitId: string,
  today: string = todayISODate(),
): Promise<void> {
  await assertOpen(date, today)
  const habit = (await allHabits()).find((item) => item.id === habitId)
  if (!habit?.id || !isCheckinHabit(habit)) throw new Error('This habit has no check-ins.')
  const stored = await blocksOn(date)
  const window = await dayWindow()
  const others = await occupied(date, stored)
  const missing = habitCheckins(habit)
    .filter(
      (checkin) => !stored.some((row) => row.habitId === habitId && row.checkinId === checkin.id),
    )
    .map((checkin) => defaultCheckinBlock(habit, checkin, date))
  for (const row of missing) {
    const problem = blockProblem(row, others, window)
    if (problem) throw new Error(problem)
  }
  for (const row of missing) await saveBlock(row, today)
}

/** Takes a committed quota check-in habit off `date`: removes all its saved blocks. */
export async function uncommitCheckinHabit(
  date: string,
  habitId: string,
  today: string = todayISODate(),
): Promise<void> {
  await assertOpen(date, today)
  const rows = (await blocksOn(date)).filter(
    (row) => row.habitId === habitId && row.checkinId != null,
  )
  for (const row of rows) if (row.id) await lifeRepo().softDelete('plan_block', row.id)
}
