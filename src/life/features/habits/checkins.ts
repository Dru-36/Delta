/**
 * Check-in habits (no database)
 * -----------------------------
 * A habit done several times a day, such as "Clean diet" with Breakfast
 * 08:30, Lunch 13:00 and Dinner 20:00. Its type is "checkins"; it holds 1–6
 * check-ins and a required count (default: all of them). Each day every
 * check-in is unlogged, done or missed. The habit is complete for the day
 * once done ≥ required, and lost once missed > total − required (it can no
 * longer reach the target; later check-ins can still be logged).
 *
 * Everything else (streaks, best runs, rates, the verdict, rest/sick/travel,
 * pauses) reads the log's ordinary `completed` flag, so a check-in habit is
 * treated exactly like any other habit. `value` holds the done count.
 *
 * Stored shape, all optional fields on existing tables (no schema change):
 *   habits.checkins           HabitCheckin[]  { id, label, time "HH:mm" }
 *   habits.requiredCheckins   number          1..N, absent = N
 *   habitLogs.checkins        { [checkinId]: "done" | "missed" }
 *   blocks.checkinId          a moved check-in's block (with habitId)
 *
 * API for screens
 * ===============
 * Pure (this file):
 *   isCheckinHabit(habit)            true for type "checkins"
 *   habitCheckins(habit)             its check-ins in time order
 *   requiredCheckins(habit)          done check-ins needed (1..N)
 *   checkinProgress(habit, log, opt) { done, missed, total, required, completed, lost, items, now, next }
 *   checkinCountLabel(progress)      "2 of 3"
 *   newCheckin(label, time)          a check-in with a fresh stable id (habit form)
 *   normalizeCheckins(list)          trims labels, sorts by time (habit form, before save)
 *   checkinsProblem(list, required)  why the setup can't be saved, or null (habit form)
 *   nextCheckinLog / allCheckinsLog / recountCheckinLog   log fields a change produces (services use these)
 *   MAX_CHECKINS, CHECKIN_BLOCK_MINUTES
 * Read models (habitMetrics.ts):
 *   todayStatusFromRows(...)         a check-in habit's row carries `checkins: CheckinProgress`;
 *                                    `progress` is done / required (1 once complete)
 *   isLogComplete(habit, value)      check-in habits: value (done count) ≥ required
 * Writes (services/habitService.ts):
 *   createHabit / updateHabit        accept input.checkins + input.requiredCheckins
 *   setCheckin(habitId, date, checkinId, "done" | "missed" | null)   log one check-in
 *   setAllCheckins(habitId, date, "done" | "missed" | null)          every unlogged one (or clear all)
 *   upsertHabitLog / toggleBooleanLog on a check-in habit mark the whole habit (see there)
 * Plan (data/dayPlan.ts, pure):
 *   planHabits(...)                  one row per habit (one commitment); check-in habits carry
 *                                    `checkins: PlanCheckin[]` (each with its block, moved flag, state)
 *   checkinPlacements(habit, date, blocks, log?)  each check-in's block: saved if moved, else default
 *   visibleBlocks(blocks, onPlan)    stored blocks plus default check-in blocks, in time order
 *   blockKey(block)                  React key / identity; default check-in blocks have no id
 *   isDefaultCheckinBlock(block)     true for an unsaved default placement
 *   planBlockTitle(block, onPlan)    "Clean diet · Lunch" for check-in blocks, else habit/title
 *   reviewCheckinRows(onPlan)        one row per check-in of each counted check-in habit
 * Plan writes (data/blockService.ts):
 *   saveBlock(block)                 a block with habitId + checkinId saves (upserts) that
 *                                    check-in's moved block; overlap checks see default blocks
 *   saveCheckinBlock(date, habitId, checkinId, start, minutes?)
 *   resetCheckinBlock(date, habitId, checkinId)   back to its default time
 *   commitCheckinHabit(date, habitId) / uncommitCheckinHabit(date, habitId)  quota habits only
 * Today (features/home/todayAgenda.ts):
 *   buildAgenda({..., splitCheckins}) habit entries carry `checkin?` (one per check-in when
 *                                    split) and `checkins?` (all of them when grouped, the default)
 *
 * Which screen calls what
 * -----------------------
 * Habit form:   newCheckin, normalizeCheckins, checkinsProblem, createHabit/updateHabit.
 * Today:        planHabits → buildAgenda; checkinProgress(habit, log, { minute }) for
 *               "Now · check-in 2 of 3" and the row's "1/3"; setCheckin on Clean / Slipped.
 * Habits page:  checkinProgress + checkinCountLabel for "2 of 3"; setCheckin from the sheet.
 * Plan:         planHabits → visibleBlocks (keys via blockKey, titles via planBlockTitle);
 *               drag ends call saveBlock (or saveCheckinBlock); "Back to default" calls
 *               resetCheckinBlock; quota check-in habits commit with commitCheckinHabit.
 * Review:       reviewCheckinRows(planHabits(...)) for one row per check-in; setCheckin
 *               for each mark; the habit still counts once in habitsDue / habitsDone.
 */

import type { CheckinState, Habit, HabitCheckin, HabitLog } from './types'

export const MAX_CHECKINS = 6

/** How long a check-in's block is on the plan unless moved and resized. */
export const CHECKIN_BLOCK_MINUTES = 30

export function isCheckinHabit(habit: Pick<Habit, 'type'>): boolean {
  return habit.type === 'checkins'
}

function minutesOf(hhmm: string): number {
  // A missing part stays NaN, as undefined * 60 + ... did before.
  const [h = NaN, m = NaN] = hhmm.split(':').map(Number)
  return h * 60 + m
}

function byTime<T extends { time: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => minutesOf(a.time) - minutesOf(b.time))
}

/** The habit's check-ins in time order; empty for other habit types. */
export function habitCheckins(habit: Pick<Habit, 'type' | 'checkins'>): HabitCheckin[] {
  if (!isCheckinHabit(habit)) return []
  return byTime(habit.checkins ?? [])
}

/** Done check-ins needed to complete the day: the setting, kept within 1..N. */
export function requiredCheckins(
  habit: Pick<Habit, 'type' | 'checkins' | 'requiredCheckins'>,
): number {
  const total = habitCheckins(habit).length
  if (total === 0) return 1
  const wanted = habit.requiredCheckins ?? total
  return Math.min(total, Math.max(1, Math.round(wanted)))
}

function randomPart(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID().replace(/-/g, '').slice(0, 12)
  return Math.random().toString(36).slice(2, 14)
}

/** A new check-in with an id that stays the same for the habit's life. */
export function newCheckin(label: string, time: string): HabitCheckin {
  return { id: `ck${randomPart()}`, label, time }
}

/** Labels trimmed, in time order: the shape a habit is saved with. */
export function normalizeCheckins(list: HabitCheckin[]): HabitCheckin[] {
  return byTime(
    list.map((checkin) => ({ id: checkin.id, label: checkin.label.trim(), time: checkin.time })),
  )
}

/** Why a check-in setup can't be saved, or null when it can. */
export function checkinsProblem(
  list: HabitCheckin[] | undefined,
  required?: number,
): string | null {
  const checkins = list ?? []
  if (checkins.length === 0) return 'Add at least one check-in.'
  if (checkins.length > MAX_CHECKINS) return `At most ${MAX_CHECKINS} check-ins.`
  if (checkins.some((checkin) => !checkin.id)) return 'Could not save the check-ins. Try again.'
  if (new Set(checkins.map((checkin) => checkin.id)).size !== checkins.length)
    return 'Could not save the check-ins. Try again.'
  if (checkins.some((checkin) => !checkin.label.trim())) return 'Name every check-in.'
  for (const checkin of checkins) {
    if (!/^\d{2}:\d{2}$/.test(checkin.time)) return `Give ${checkin.label.trim()} a time.`
    const minutes = minutesOf(checkin.time)
    if (minutes < 0 || minutes >= 24 * 60 || minutes % 15 !== 0) return 'Use 15-minute steps.'
  }
  if (new Set(checkins.map((checkin) => checkin.time)).size !== checkins.length)
    return 'Give each check-in its own time.'
  if (
    required != null &&
    (!Number.isInteger(required) || required < 1 || required > checkins.length)
  ) {
    return `Count it done at 1 to ${checkins.length} check-ins.`
  }
  return null
}

/** One check-in as a day sees it. */
export interface CheckinItem {
  checkin: HabitCheckin
  /** Undefined: not logged yet. */
  state?: CheckinState
  /** HH:mm: its plan time that day (moved, or its default). */
  time: string
}

export interface CheckinProgress {
  done: number
  missed: number
  total: number
  required: number
  /** Done ≥ required: the habit is done for the day. */
  completed: boolean
  /** Too many missed to reach the target: the habit is missed for the day. */
  lost: boolean
  /** Every check-in in time order, with its state. */
  items: CheckinItem[]
  /** The latest unlogged check-in whose time has come (needs `minute`). */
  now?: CheckinItem
  /** The first unlogged check-in still to come (needs `minute`). */
  next?: CheckinItem
}

/** The day's states keyed by check-in id, dropping ids the habit no longer has. */
function statesFor(
  habit: Habit,
  log: Pick<HabitLog, 'checkins'> | undefined,
): Map<string, CheckinState> {
  const known = new Set(habitCheckins(habit).map((checkin) => checkin.id))
  const states = new Map<string, CheckinState>()
  for (const [id, state] of Object.entries(log?.checkins ?? {})) {
    if (known.has(id) && (state === 'done' || state === 'missed')) states.set(id, state)
  }
  return states
}

function counts(habit: Habit, states: Map<string, CheckinState>) {
  const total = habitCheckins(habit).length
  const required = requiredCheckins(habit)
  let done = 0
  let missed = 0
  for (const state of states.values()) {
    if (state === 'done') done += 1
    else missed += 1
  }
  return { done, missed, total, required }
}

/**
 * Where a check-in habit stands on a day. `minute` (minutes since midnight)
 * picks Now and Next; `times` (check-in id → HH:mm) overrides default times
 * with the day's moved blocks. `completed` is the log's stored flag, the one
 * streaks and the verdict read.
 */
export function checkinProgress(
  habit: Habit,
  log: Pick<HabitLog, 'checkins' | 'completed'> | undefined,
  options: { minute?: number; times?: Record<string, string> } = {},
): CheckinProgress {
  const states = statesFor(habit, log)
  const { done, missed, total, required } = counts(habit, states)
  const items = byTime(
    habitCheckins(habit).map((checkin) => ({
      checkin,
      state: states.get(checkin.id),
      time: options.times?.[checkin.id] ?? checkin.time,
    })),
  )
  const completed = Boolean(log?.completed)
  const lost = !completed && missed > total - required
  const result: CheckinProgress = { done, missed, total, required, completed, lost, items }
  if (options.minute != null) {
    const minute = options.minute
    const open = items.filter((item) => !item.state)
    result.now = [...open].reverse().find((item) => minutesOf(item.time) <= minute)
    result.next = open.find((item) => minutesOf(item.time) > minute)
  }
  return result
}

/** "2 of 3": done check-ins against all of them. */
export function checkinCountLabel(progress: Pick<CheckinProgress, 'done' | 'total'>): string {
  return `${progress.done} of ${progress.total}`
}

/**
 * The log fields after one check-in changes (null clears it): the states,
 * the done count as `value`, and `completed` once done ≥ required.
 */
export function nextCheckinLog(
  habit: Habit,
  log: Pick<HabitLog, 'checkins'> | undefined,
  checkinId: string,
  state: CheckinState | null,
): { checkins: Record<string, CheckinState>; value: number; completed: boolean } {
  if (!habitCheckins(habit).some((checkin) => checkin.id === checkinId))
    throw new Error('That check-in is not part of this habit.')
  // States of check-ins since removed from the habit stay stored but never count.
  const stored: Record<string, CheckinState> = { ...(log?.checkins ?? {}) }
  if (state) stored[checkinId] = state
  else delete stored[checkinId]
  return logFields(habit, stored)
}

/** Every unlogged check-in set to `state`; null clears every check-in. */
export function allCheckinsLog(
  habit: Habit,
  log: Pick<HabitLog, 'checkins'> | undefined,
  state: CheckinState | null,
): { checkins: Record<string, CheckinState>; value: number; completed: boolean } {
  const stored: Record<string, CheckinState> = { ...(log?.checkins ?? {}) }
  for (const checkin of habitCheckins(habit)) {
    if (!state) delete stored[checkin.id]
    else if (!stored[checkin.id]) stored[checkin.id] = state
  }
  return logFields(habit, stored)
}

/** The same day's fields counted again, after the habit's check-ins or count changed. */
export function recountCheckinLog(
  habit: Habit,
  log: Pick<HabitLog, 'checkins'> | undefined,
): { checkins: Record<string, CheckinState>; value: number; completed: boolean } {
  return logFields(habit, { ...(log?.checkins ?? {}) })
}

function logFields(habit: Habit, stored: Record<string, CheckinState>) {
  const { done, required } = counts(habit, statesFor(habit, { checkins: stored }))
  return { checkins: stored, value: done, completed: done >= required }
}
