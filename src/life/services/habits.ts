/**
 * Habit service: every habit write goes through here (screens never touch Dexie).
 * Habits: createHabit, updateHabit, archiveHabit, unarchiveHabit, reorderHabits.
 * Logging a day: toggleBooleanLog, upsertHabitLog (tick or amount), setCheckin / setAllCheckins
 * (check-in habits), markHabitMissed, setHabitExcused. One habit_log row per habit and date, with a
 * deterministic id (an existing row for that habit and date is updated instead). Logging is allowed
 * for today and the days still in grace; each log re-scores that day's verdict in the same
 * transaction as the log itself. Behaviour follows Arc's habitService.
 */
import { canLogDate, GRACE_DAYS, type PauseKind } from '../data/dayRules'
import {
  allCheckinsLog,
  checkinsProblem,
  isCheckinHabit,
  nextCheckinLog,
  normalizeCheckins,
  recountCheckinLog,
} from '../features/habits/checkins'
import { isLogComplete } from '../features/habits/habitMetrics'
import type {
  CheckinState,
  Habit,
  HabitInput,
  HabitLog,
  LogSetBy,
} from '../features/habits/types'
import { DOT_COLORS } from '../shared/lib/palette'
import { todayISODate } from '../shared/lib/money'
import { rescoreDay } from './dayStore'
import { allHabits, findLog, lifeDb, lifeRepo, saveHabit, saveHabitLog } from './store'

/** Active habits at once. Archive one to add another. */
export const MAX_ACTIVE_HABITS = 7

export const HABIT_TEMPLATES: HabitInput[] = [
  {
    name: 'Drink water',
    description: 'Stay hydrated',
    icon: '💧',
    color: DOT_COLORS[0].value,
    type: 'quantity',
    targetValue: 8,
    unit: 'glasses',
    frequency: { type: 'daily' },
  },
  {
    name: 'Exercise',
    description: 'Move your body',
    icon: '🏃',
    color: DOT_COLORS[2].value,
    type: 'timer',
    targetValue: 30,
    unit: 'minutes',
    frequency: { type: 'daily' },
  },
  {
    name: 'Read',
    description: 'A little every day',
    icon: '📖',
    color: DOT_COLORS[3].value,
    type: 'timer',
    targetValue: 20,
    unit: 'minutes',
    frequency: { type: 'daily' },
  },
  {
    name: 'Meditate',
    description: 'Quiet the noise',
    icon: '🧘',
    color: DOT_COLORS[5].value,
    type: 'timer',
    targetValue: 10,
    unit: 'minutes',
    frequency: { type: 'daily' },
  },
  {
    name: 'No junk food',
    description: 'Skip the empty calories',
    icon: '🥗',
    color: DOT_COLORS[0].value,
    type: 'boolean',
    frequency: { type: 'daily' },
  },
  {
    name: 'Journal',
    description: 'Write a few honest lines',
    icon: '✍️',
    color: DOT_COLORS[7].value,
    type: 'boolean',
    frequency: { type: 'daily' },
  },
]

/** Habits are logged for today and the days still in grace, never further back. */
function assertLoggable(date: string): void {
  const today = todayISODate()
  if (!canLogDate(date, today)) {
    throw new Error(
      date > today
        ? "That day hasn't started yet."
        : `Days older than ${GRACE_DAYS} days are closed.`,
    )
  }
}

/** A check-in habit's setup from the form, checked; other types get none. */
function checkinFields(
  input: HabitInput,
): Pick<Habit, 'checkins' | 'requiredCheckins'> | undefined {
  if (input.type !== 'checkins') return undefined
  const checkins = normalizeCheckins(input.checkins ?? [])
  const required = input.requiredCheckins ?? checkins.length
  const problem = checkinsProblem(checkins, required)
  if (problem) throw new Error(problem)
  return { checkins, requiredCheckins: required }
}

async function requireHabit(habitId: string): Promise<Habit> {
  const habit = (await allHabits()).find((row) => row.id === habitId)
  if (!habit) throw new Error('Habit not found.')
  return habit
}

/** Active habits (not archived), in list order. */
export async function listActiveHabits(): Promise<Habit[]> {
  return (await allHabits())
    .filter((habit) => !habit.archivedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id)))
}

/**
 * Inserts a habit at the end of the active list.
 * @returns the new habit's id
 */
export async function createHabit(input: HabitInput): Promise<string> {
  return lifeRepo().transact(async () => {
    const active = await listActiveHabits()
    if (active.length >= MAX_ACTIVE_HABITS) {
      throw new Error(`You have ${MAX_ACTIVE_HABITS} active habits. Archive one to add another.`)
    }
    const all = await allHabits()
    const maxOrder = all.reduce((max, habit) => Math.max(max, habit.sortOrder), 0)
    const identity =
      input.identity?.trim() || `I am someone who ${input.name.trim().toLowerCase()}.`
    const saved = await saveHabit({
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      icon: input.icon,
      color: input.color,
      type: input.type,
      targetValue: input.targetValue,
      unit: input.unit,
      frequency: input.frequency,
      goalId: input.goalId ?? null,
      identity,
      ...checkinFields(input),
      ...(input.missReasons ? { missReasons: input.missReasons } : {}),
      ...(input.private ? { private: true } : {}),
      ...(input.auto ? { auto: input.auto } : {}),
      sortOrder: maxOrder + 1,
      createdAt: new Date().toISOString(),
    })
    return saved.id as string
  })
}

/**
 * Replaces editable fields. Does not touch logs or sortOrder, except that a check-in habit's today
 * is recounted when its check-ins or count change. Changing away from check-ins keeps the old
 * setup on the row, unused.
 */
export async function updateHabit(id: string, input: HabitInput): Promise<void> {
  await lifeRepo().transact(async () => {
    const existing = await requireHabit(id)
    const checkins = checkinFields(input)
    const saved = await saveHabit({
      ...existing,
      ...checkins,
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      icon: input.icon,
      color: input.color,
      type: input.type,
      targetValue: input.targetValue,
      unit: input.unit,
      frequency: input.frequency,
      goalId: input.goalId ?? null,
      identity: input.identity?.trim() || existing.identity,
      // Unset clears the set (shared reasons only); private is written either way so it can be turned off.
      missReasons: input.missReasons,
      private: Boolean(input.private),
      auto: input.auto,
    })
    if (checkins) {
      const log = await findLog(id, todayISODate())
      if (log && !log.excused) await saveHabitLog({ ...log, ...recountCheckinLog(saved, log) })
    }
  })
}

/** Archives (never deletes): history stays so streaks and heatmaps remain honest. */
export async function archiveHabit(id: string): Promise<void> {
  await lifeRepo().transact(async () => {
    const row = await lifeDb().habit.get(id)
    if (!row || row.deleted_at) return
    await lifeRepo().update('habit', id, { archived_at: new Date().toISOString() })
  })
}

/** Restores an archived habit to the active list. */
export async function unarchiveHabit(id: string): Promise<void> {
  await lifeRepo().transact(async () => {
    const row = await lifeDb().habit.get(id)
    if (!row || row.deleted_at) return
    await lifeRepo().update('habit', id, { archived_at: null })
  })
}

/** Writes sortOrder 0..n-1 in the given id order. */
export async function reorderHabits(ids: string[]): Promise<void> {
  await lifeRepo().transact(async () => {
    for (let index = 0; index < ids.length; index += 1) {
      const id = ids[index] as string
      const row = await lifeDb().habit.get(id)
      if (row && !row.deleted_at) await lifeRepo().update('habit', id, { sort_order: index })
    }
  })
}

type CheckinFields = { checkins: Record<string, CheckinState>; value: number; completed: boolean }

/** Writes a check-in habit's day: its states, done count and completed flag. */
async function writeCheckinLog(
  habitId: string,
  date: string,
  existing: HabitLog | undefined,
  fields: CheckinFields,
  note?: string,
  setBy: LogSetBy = 'user',
): Promise<void> {
  const loggedAt = new Date().toISOString()
  if (existing) {
    await saveHabitLog({
      ...existing,
      ...fields,
      ...(note !== undefined ? { note } : {}),
      // Completing the habit after all takes back a rest/sick/travel excuse, as for other habits.
      excused: fields.completed ? undefined : existing.excused,
      setBy,
      loggedAt,
    })
    return
  }
  if (Object.keys(fields.checkins).length === 0 && note === undefined) return
  await saveHabitLog({ habitId, date, ...fields, note, setBy, loggedAt })
}

async function requireCheckinHabit(habitId: string): Promise<Habit> {
  const habit = await requireHabit(habitId)
  if (!isCheckinHabit(habit)) throw new Error('This habit has no check-ins.')
  return habit
}

/**
 * Logs one check-in of a check-in habit on a date: done, missed, or null to clear it. Updates the
 * day's states, `value` (the done count) and `completed` (done >= required) together, so streaks
 * and the verdict see it.
 */
export async function setCheckin(
  habitId: string,
  date: string,
  checkinId: string,
  state: CheckinState | null,
  setBy: LogSetBy = 'user',
): Promise<void> {
  assertLoggable(date)
  await lifeRepo().transact(async () => {
    const habit = await requireCheckinHabit(habitId)
    const existing = await findLog(habitId, date)
    await writeCheckinLog(
      habitId,
      date,
      existing,
      nextCheckinLog(habit, existing, checkinId, state),
      undefined,
      setBy,
    )
    await rescoreDay(date)
  })
}

/**
 * Marks a whole check-in habit's day at once: every check-in not yet logged becomes `state`; null
 * clears every check-in.
 */
export async function setAllCheckins(
  habitId: string,
  date: string,
  state: CheckinState | null,
  setBy: LogSetBy = 'user',
): Promise<void> {
  assertLoggable(date)
  await lifeRepo().transact(async () => {
    const habit = await requireCheckinHabit(habitId)
    const existing = await findLog(habitId, date)
    await writeCheckinLog(
      habitId,
      date,
      existing,
      allCheckinsLog(habit, existing, state),
      undefined,
      setBy,
    )
    await rescoreDay(date)
  })
}

/**
 * Creates or updates a day's log.
 * Boolean: pass completed true/false (toggle).
 * Quantity/timer: pass value; completed is true when value >= target.
 * Check-in habits: marks the whole day (prefer setCheckin): completed true sets every unlogged
 * check-in done, false sets them missed.
 */
export async function upsertHabitLog(
  habitId: string,
  date: string,
  payload: { completed?: boolean; value?: number; note?: string; setBy?: LogSetBy },
): Promise<void> {
  assertLoggable(date)
  await lifeRepo().transact(async () => {
    await writeHabitLog(habitId, date, payload)
    // A late log (or a change after the review) re-decides that day's verdict.
    await rescoreDay(date)
  })
}

async function writeHabitLog(
  habitId: string,
  date: string,
  payload: { completed?: boolean; value?: number; note?: string; setBy?: LogSetBy },
): Promise<void> {
  const habit = await requireHabit(habitId)
  const existing = await findLog(habitId, date)
  if (isCheckinHabit(habit)) {
    const fields = allCheckinsLog(habit, existing, payload.completed ? 'done' : 'missed')
    await writeCheckinLog(habitId, date, existing, fields, payload.note, payload.setBy)
    return
  }
  const completed = isLogComplete(habit, payload.value, payload.completed)
  const loggedAt = new Date().toISOString()
  await saveHabitLog({
    ...existing,
    habitId,
    date,
    completed,
    value: payload.value,
    note: payload.note,
    setBy: payload.setBy ?? 'user',
    // Doing the habit after all takes back a rest/sick/travel excuse, and a "missed" mark.
    excused: completed ? undefined : existing?.excused,
    missed: completed ? undefined : existing?.missed,
    loggedAt,
  })
}

/**
 * Marks one habit's day missed on purpose (the evening review, or Missed on a past day). The day
 * then counts as missed at once: the streak resets to 0 even inside grace. Any amount already
 * logged is kept. A check-in habit marks its open check-ins missed. Logging the day done later, or
 * setting it aside, takes the mark back.
 */
export async function markHabitMissed(habitId: string, date: string): Promise<void> {
  assertLoggable(date)
  await lifeRepo().transact(async () => {
    const habit = await requireHabit(habitId)
    if (isCheckinHabit(habit)) {
      await setAllCheckins(habitId, date, 'missed')
      return
    }
    const existing = await findLog(habitId, date)
    await saveHabitLog({
      ...existing,
      habitId,
      date,
      completed: false,
      missed: true,
      excused: undefined,
      setBy: 'user',
      loggedAt: new Date().toISOString(),
    })
    await rescoreDay(date)
  })
}

/**
 * Sets one habit's day aside (rest, sick, travel), or takes that back with null. An excused day is
 * not due, so streaks and rates step over it.
 */
export async function setHabitExcused(
  habitId: string,
  date: string,
  kind: PauseKind | null,
): Promise<void> {
  await lifeRepo().transact(async () => {
    const existing = await findLog(habitId, date)
    const loggedAt = new Date().toISOString()
    if (existing) {
      if (!kind) {
        // A check-in habit's day counts again as its check-ins stand.
        const habit = (await allHabits()).find((row) => row.id === habitId)
        const recount = habit && isCheckinHabit(habit) ? recountCheckinLog(habit, existing) : {}
        await saveHabitLog({ ...existing, ...recount, excused: undefined, loggedAt })
      } else {
        await saveHabitLog({
          ...existing,
          excused: kind,
          completed: false,
          missed: undefined,
          loggedAt,
        })
      }
    } else {
      if (!kind) return
      await saveHabitLog({ habitId, date, completed: false, excused: kind, loggedAt })
    }
    // Inside grace the day is re-decided; older days keep their verdict (only the habit's streak changes).
    await rescoreDay(date)
  })
}

/**
 * One-tap complete/uncomplete for boolean habits on a given date. A check-in habit: done clears
 * every check-in; not done marks the unlogged ones done.
 */
export async function toggleBooleanLog(
  habitId: string,
  date: string = todayISODate(),
  setBy: LogSetBy = 'user',
): Promise<void> {
  const existing = await findLog(habitId, date)
  const habit = (await allHabits()).find((row) => row.id === habitId)
  if (habit && isCheckinHabit(habit)) {
    await setAllCheckins(habitId, date, existing?.completed ? null : 'done', setBy)
    return
  }
  await upsertHabitLog(habitId, date, { completed: !existing?.completed, setBy })
}
