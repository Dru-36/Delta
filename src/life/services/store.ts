/**
 * Life store: the plumbing under the habit, day and settings services.
 * Holds the db and repo they use (the app's, or a test's via setLifeDb), reads live rows as Arc's
 * domain types, and saves habits, habit logs and days one row per thing: a habit's log for a date
 * and a date's day record each have a deterministic id, and an existing row for the same key (for
 * example one brought over from Arc) is updated in place, never duplicated.
 * Every write goes through the repo, so the row and its outbox entry commit together.
 */
import { v5 as uuidv5 } from 'uuid'
import { db as appDb, type TrackerDB } from '../../db/db'
import { createRepo, repo as appRepo } from '../../db/repo'
import type { BaseRow, TableName, TableRows } from '../../db/types'
import type { DayBlock } from '../data/dayPlan'
import type { DayRecord } from '../data/dayRules'
import type { Habit, HabitLog } from '../features/habits/types'
import {
  blockFromRow,
  dayFromRow,
  dayToRow,
  habitFromRow,
  habitLogFromRow,
  habitLogToRow,
  habitToRow,
} from '../rows'

type Repo = ReturnType<typeof createRepo>

const NAMESPACE = '6d2f4c1e-8a3b-4e7d-9f10-5b7c2a9e4d38'

/** One habit_log per habit and date, the same id on every device. */
export const habitLogId = (habitId: string, date: string) =>
  uuidv5(`habitlog:${habitId}:${date}`, NAMESPACE)
/** One life_day per date, the same id on every device. */
export const lifeDayId = (date: string) => uuidv5(`lifeday:${date}`, NAMESPACE)
/** The single life_settings row. */
export const LIFE_SETTINGS_ID = uuidv5('life-settings', NAMESPACE)

let ctx: { db: TrackerDB; repo: Repo } = { db: appDb, repo: appRepo }

/** Points the life services at another database (tests). Call with no argument to reset. */
export function setLifeDb(db?: TrackerDB): void {
  ctx = db ? { db, repo: createRepo(db) } : { db: appDb, repo: appRepo }
}

export const lifeDb = (): TrackerDB => ctx.db
export const lifeRepo = (): Repo => ctx.repo

export const isLive = <T extends BaseRow>(row: T): boolean => row.deleted_at === null

/** Every live row of a table. */
export async function liveRows<K extends TableName>(table: K): Promise<TableRows[K][]> {
  return (await ctx.db.synced(table).toArray()).filter(isLive)
}

export async function allHabits(): Promise<Habit[]> {
  return (await liveRows('habit')).map(habitFromRow)
}

export async function allLogs(): Promise<HabitLog[]> {
  return (await liveRows('habit_log')).map(habitLogFromRow)
}

export async function allDays(): Promise<DayRecord[]> {
  return (await liveRows('life_day')).map(dayFromRow)
}

export async function allBlocks(): Promise<DayBlock[]> {
  return (await liveRows('plan_block')).map(blockFromRow)
}

/** The live log for a habit on a date, if any. */
export async function findLog(habitId: string, date: string): Promise<HabitLog | undefined> {
  const rows = await ctx.db.habit_log.where('[habit_id+date]').equals([habitId, date]).toArray()
  const row = rows.find(isLive)
  return row ? habitLogFromRow(row) : undefined
}

/** The live day record for a date, if any. */
export async function getDay(date: string): Promise<DayRecord | undefined> {
  const row = (await ctx.db.life_day.where('date').equals(date).toArray()).find(isLive)
  return row ? dayFromRow(row) : undefined
}

/** Writes one habit (insert, or update when it has an id that exists). Returns the saved habit. */
export async function saveHabit(habit: Habit): Promise<Habit> {
  const { id, ...columns } = habitToRow(habit)
  const existing = id ? await ctx.db.habit.get(id) : undefined
  if (existing) return habitFromRow(await ctx.repo.update('habit', existing.id, columns))
  return habitFromRow(await ctx.repo.insert('habit', { ...columns, ...(id ? { id } : {}) }))
}

/** Writes a habit log: the existing row for that habit and date, else one with the deterministic id. */
export async function saveHabitLog(log: HabitLog): Promise<HabitLog> {
  const { id: _id, ...columns } = habitLogToRow(log)
  const rows = await ctx.db.habit_log
    .where('[habit_id+date]')
    .equals([log.habitId, log.date])
    .toArray()
  const existing = rows.find(isLive) ?? rows[0]
  if (existing) {
    if (existing.deleted_at) await ctx.repo.restore('habit_log', existing.id)
    return habitLogFromRow(await ctx.repo.update('habit_log', existing.id, columns))
  }
  const id = habitLogId(log.habitId, log.date)
  return habitLogFromRow(await ctx.repo.insert('habit_log', { ...columns, id }))
}

/**
 * Writes a day record whole (a field left out clears the column): the existing row for that date,
 * else one with the deterministic id.
 */
export async function saveDay(day: DayRecord): Promise<DayRecord> {
  const { id: _id, ...columns } = dayToRow(day)
  const rows = await ctx.db.life_day.where('date').equals(day.date).toArray()
  const existing = rows.find(isLive) ?? rows[0]
  if (existing) {
    if (existing.deleted_at) await ctx.repo.restore('life_day', existing.id)
    return dayFromRow(await ctx.repo.update('life_day', existing.id, columns))
  }
  return dayFromRow(await ctx.repo.insert('life_day', { ...columns, id: lifeDayId(day.date) }))
}
