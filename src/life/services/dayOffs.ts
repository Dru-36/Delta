/**
 * Days off (see data/dayOff.ts): setting one, ending one, and marking the habits it pauses. The
 * list lives in the synced settings; each paused habit's day is a habit_log with `excused`, exactly
 * as if it had been set aside by hand, so streaks, verdicts, auto ticks and reminders need no rule
 * of their own.
 *
 * applyDayOffs writes the marks up to today. It runs before every scoring and auto-tick pass, so a
 * vacation holds even when the app was not opened for some of its days. Writing again changes nothing.
 */
import { v4 as uuid } from 'uuid'
import {
  carve,
  coversDate,
  datesBetween,
  dayOffOn,
  exceptKey,
  overRestLimit,
  pausesHabit,
  REST_PER_WEEK,
  weekStart,
  type DayOff,
} from '../data/dayOff'
import { canLogDate, oldestOpenDate, type PauseKind } from '../data/dayRules'
import { fitbitTrainedDates, matchWorkouts } from '../../domain/health/fitbitWorkouts'
import { toLocalDate } from '../../domain/dates'
import { habitStartDate, indexLogsByDate, isDueOnDate } from '../features/habits/habitMetrics'
import type { Habit, HabitLog } from '../features/habits/types'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { rescoreDay } from './dayStore'
import { setHabitExcused, upsertHabitLog } from './habits'
import { getSettings, updateSettings } from './settings'
import { allDays, allHabits, allLogs, getDay, liveRows, saveDay, saveHabitLog } from './store'

export async function listDayOffs(): Promise<DayOff[]> {
  return (await getSettings()).dayOffs ?? []
}

/**
 * Whether a day off pauses every habit there was on a date. Such a day is paused whole, as "Pause
 * today" does: not scored, even when a habit had already ticked itself that morning.
 */
function pausesAll(off: DayOff, date: string, habits: Habit[]): boolean {
  const there = habits.filter(
    (h) => !(h.archivedAt && date >= h.archivedAt.slice(0, 10)) && habitStartDate(h) <= date,
  )
  return there.length > 0 && there.every((h) => pausesHabit(off, h.id as string, date))
}

/** The day off that pauses all of a date, if one does. */
export async function wholeDayOff(date: string): Promise<DayOff | undefined> {
  const off = dayOffOn(await listDayOffs(), date)
  return off && pausesAll(off, date, await allHabits()) ? off : undefined
}

/**
 * Marks every habit day the days off pause, up to today. A day already done stays done. Past days
 * are only marked on a device that holds day records from that time: a new device that has the
 * settings but not yet the logs must not write over them.
 * @returns the number of logs written
 */
export async function applyDayOffs(
  today: string = todayISODate(),
  offs?: DayOff[],
): Promise<number> {
  const list = offs ?? (await listDayOffs())
  if (!list.some((off) => off.from <= today && off.habits.length > 0)) return 0
  const [habits, logs, days] = await Promise.all([allHabits(), allLogs(), allDays()])
  const first = offs ? '' : (days.map((day) => day.date).sort()[0] ?? today)
  let written = 0
  // Whole days first, so a day never passes through "won" while its habits are being marked.
  const byDay = new Map(days.map((day) => [day.date, day]))
  for (const off of list) {
    if (off.from > today || off.habits.length === 0) continue
    const last = off.to === null || off.to > today ? today : off.to
    for (const date of datesBetween(off.from, last)) {
      if (date < first && date !== today) continue
      const day = byDay.get(date)
      // A verdict on a closed day is final.
      if (day?.paused || (day?.verdict && !canLogDate(date, today))) continue
      if (!pausesAll(off, date, habits)) continue
      await saveDay({
        ...day,
        date,
        nonNegotiables: day?.nonNegotiables ?? [],
        safeToSpendPaise: day?.safeToSpendPaise ?? 0,
        misses: [],
        paused: off.kind,
        verdict: undefined,
        verdictReason: undefined,
        unscored: undefined,
        reviewAt: undefined,
      })
    }
  }
  for (const habit of habits) {
    const id = habit.id as string
    const byDate = indexLogsByDate(logs.filter((log) => log.habitId === id))
    for (const off of list) {
      if (!off.habits.includes(id)) continue
      const last = off.to === null || off.to > today ? today : off.to
      for (const date of datesBetween(off.from, last)) {
        if (date < first && date !== today) continue
        const log = byDate.get(date)
        if (log?.completed || log?.excused || !pausesHabit(off, id, date)) continue
        if (!isDueOnDate(habit, date, byDate)) continue
        await setHabitExcused(id, date, off.kind)
        written += 1
      }
    }
  }
  return written
}

/** Dates with a finished workout, or a Fitbit one long enough to count. */
export async function trainedDates(): Promise<Set<string>> {
  const sessions = (await liveRows('workout_session')).filter((s) => s.finished_at !== null)
  const workouts = await liveRows('fitbit_workout')
  const out = fitbitTrainedDates(workouts, matchWorkouts(workouts, sessions))
  for (const s of sessions) out.add(toLocalDate(new Date(s.started_at)))
  return out
}

/** Minutes trained on a date, in workouts here and ones only Fitbit recorded. 0 with none. */
export async function minutesTrained(date: string): Promise<number> {
  const sessions = (await liveRows('workout_session')).filter((s) => s.finished_at !== null)
  const workouts = await liveRows('fitbit_workout')
  const matched = matchWorkouts(workouts, sessions)
  const minutes = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 60_000
  let sum = 0
  for (const s of sessions)
    if (toLocalDate(new Date(s.started_at)) === date)
      sum += Math.max(1, minutes(s.started_at, s.finished_at as string))
  const counts = fitbitTrainedDates(
    workouts.filter((w) => w.date === date),
    matched,
  )
  if (counts.has(date))
    for (const w of workouts)
      if (w.date === date && !w.hidden && !matched.has(w.id))
        sum += w.active_min ?? minutes(w.start_time, w.end_time)
  return Math.round(sum)
}

/**
 * Rest days that use the weekly limit: days off for rest, and days marked rest before days off
 * existed. A rest day trained on after all does not use it. `without` leaves one day off out.
 */
export async function restDaysUsed(without?: string): Promise<Set<string>> {
  const [offs, dayLogs, trained] = await Promise.all([
    listDayOffs(),
    liveRows('day_log'),
    trainedDates(),
  ])
  const out = new Set(dayLogs.filter((d) => d.rest_day === true).map((d) => d.date))
  for (const off of offs) {
    if (off.id === without) continue
    for (const date of [...out]) if (coversDate(off, date)) out.delete(date)
    if (off.kind === 'rest' && off.to) for (const d of datesBetween(off.from, off.to)) out.add(d)
  }
  for (const date of trained) out.delete(date)
  return out
}

export const REST_LIMIT_TEXT = `Rest is ${REST_PER_WEEK} days a week at most. For longer, pick Vacation or Sick.`

/**
 * Writes a new list and brings the open days in line with it: habit days it no longer pauses count
 * again, new ones are marked. `opens` is a day off that takes over days paused by hand ("Pause
 * today"), so the habits that still count can count. Resolves with an undo that puts every log and
 * day it touched back as it was.
 */
async function commit(next: DayOff[], today: string, opens?: DayOff): Promise<() => Promise<void>> {
  const [offs, habits, allRows, dayRows] = await Promise.all([
    listDayOffs(),
    allHabits(),
    allLogs(),
    allDays(),
  ])
  const logs = allRows.filter((log) => canLogDate(log.date, today))
  const days = dayRows.filter((day) => canLogDate(day.date, today))
  const opened = new Set(
    days
      .filter((day) => {
        const was = dayOffOn(offs, day.date)
        return (
          day.paused &&
          ((opens && coversDate(opens, day.date)) || (was && pausesAll(was, day.date, habits)))
        )
      })
      .map((day) => day.date),
  )
  await updateSettings({ dayOffs: next })
  for (const day of days) if (opened.has(day.date)) await saveDay({ ...day, paused: undefined })
  for (const log of logs) {
    if (!log.excused) continue
    const now = dayOffOn(next, log.date)
    if (now && pausesHabit(now, log.habitId, log.date)) {
      if (now.kind !== log.excused) await setHabitExcused(log.habitId, log.date, now.kind)
      continue
    }
    // A habit set aside on its own is not this list's to lift.
    const was = dayOffOn(offs, log.date)
    if (opened.has(log.date) || (was && pausesHabit(was, log.habitId, log.date)))
      await setHabitExcused(log.habitId, log.date, null)
  }
  await applyDayOffs(today, next)
  for (const date of opened) await rescoreDay(date, today)

  return async () => {
    await updateSettings({ dayOffs: offs })
    const had = new Map(logs.map((log) => [exceptKey(log.date, log.habitId), log]))
    const touched = new Set<string>(opened)
    for (const log of (await allLogs()).filter((row) => canLogDate(row.date, today))) {
      const was: HabitLog | undefined = had.get(exceptKey(log.date, log.habitId))
      // Done since then: that stays, only the pause is undone.
      if (log.completed || was?.excused === log.excused) continue
      if (was) await saveHabitLog(was)
      else await setHabitExcused(log.habitId, log.date, null)
      touched.add(log.date)
    }
    for (const day of await allDays()) {
      // A day this change paused goes back to how it was, or to a plain open day.
      const was = days.find((row) => row.date === day.date)
      if (!canLogDate(day.date, today)) continue
      if (was ? touched.has(day.date) || was.paused !== day.paused : day.paused) {
        await saveDay(was ?? { ...day, paused: undefined })
        touched.add(day.date)
      }
    }
    for (const date of touched) await rescoreDay(date, today)
  }
}

export interface DayOffInput {
  /** The day off being changed; absent for a new one. */
  id?: string
  kind: PauseKind
  from: string
  to: string | null
  habits: string[]
}

/**
 * Sets a day off, or changes one. It can start on any day still open (the last four) or later, and
 * takes the place of any other day off on the same dates. Resolves with an undo.
 */
export async function saveDayOff(
  input: DayOffInput,
  today: string = todayISODate(),
): Promise<() => Promise<void>> {
  const offs = await listDayOffs()
  const existing = offs.find((off) => off.id === input.id)
  if (input.from < oldestOpenDate(today) && input.from !== existing?.from)
    throw new Error('Days older than 4 days are closed.')
  if (input.to !== null && input.to < input.from)
    throw new Error('The last day is before the first.')
  if (input.kind === 'rest') {
    if (input.to === null) throw new Error(REST_LIMIT_TEXT)
    const trained = await trainedDates()
    const dates = datesBetween(input.from, input.to).filter((date) => !trained.has(date))
    if (overRestLimit(dates, await restDaysUsed(input.id)).length > 0)
      throw new Error(REST_LIMIT_TEXT)
  }
  // Another reason partway through (sick on a vacation): the days before keep the first one.
  const splits = Boolean(
    existing && existing.kind !== input.kind && existing.from < today && existing.from < input.from,
  )
  const off: DayOff = {
    id: existing && !splits ? existing.id : uuid(),
    kind: input.kind,
    from: input.from,
    to: input.to,
    habits: input.habits,
    ...(existing?.except ? { except: existing.except } : {}),
  }
  const others = carve(
    splits ? offs : offs.filter((row) => row.id !== input.id),
    off.from,
    off.to,
    uuid,
  )
  const next = [...others, off].sort((a, b) => a.from.localeCompare(b.from))
  return commit(next, today, off)
}

/**
 * "I'm back", "Undo" or "Remove": the day off ends with yesterday, or goes altogether when it had
 * not started before today. Resolves with an undo.
 */
export async function endDayOff(
  id: string,
  today: string = todayISODate(),
): Promise<() => Promise<void>> {
  const offs = await listDayOffs()
  const next = offs.flatMap((off) => {
    if (off.id !== id) return [off]
    const over = off.to !== null && off.to < today
    return off.from >= today || over ? [] : [{ ...off, to: shiftISODate(today, -1) }]
  })
  return commit(next, today)
}

/** One habit's day counts after all, whatever paused it. The rest of the day off stands. */
export async function countHabitDay(habitId: string, date: string): Promise<void> {
  const offs = await listDayOffs()
  const off = dayOffOn(offs, date)
  const day = await getDay(date)
  if (day?.paused && (await wholeDayOff(date))) await saveDay({ ...day, paused: undefined })
  if (off && pausesHabit(off, habitId, date)) {
    const except = [...(off.except ?? []), exceptKey(date, habitId)]
    await updateSettings({ dayOffs: offs.map((row) => (row === off ? { ...off, except } : row)) })
  }
  await setHabitExcused(habitId, date, null)
}

/** "Count it": a paused habit done anyway is ticked, by the owner. */
export async function countAsDone(habitId: string, date: string): Promise<void> {
  await countHabitDay(habitId, date)
  await upsertHabitLog(habitId, date, { completed: true, setBy: 'user' })
}

/** Rest days in the week of a date, for "1 of 2 rest days used this week". */
export async function restUsedInWeek(date: string, without?: string): Promise<number> {
  const monday = weekStart(date)
  return [...(await restDaysUsed(without))].filter((d) => weekStart(d) === monday).length
}
