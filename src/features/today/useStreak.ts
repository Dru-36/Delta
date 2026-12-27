import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { currentStreak, dayStatuses, longestStreak, type DayStatus } from '../../domain/streak'
import { toLocalDate, type LocalDate } from '../../domain/dates'
import { datesBetween } from '../../life/data/dayOff'
import { listDayOffs } from '../../life/services/dayOffs'
import { fitbitTrainedDates, matchWorkouts } from '../../domain/health/fitbitWorkouts'

export interface Streak {
  statuses: Map<LocalDate, DayStatus>
  /** Every day marked rest, including any the weekly cap would ignore. */
  rested: Set<LocalDate>
  /** Days off up to today: they hold the streak where it is. */
  held: Set<LocalDate>
  current: number
  longest: number
}

/**
 * Trained days come from finished workouts and Fitbit's own workouts of 20 minutes or more (not
 * hidden, not the same as a session); days off, for any reason, hold the streak. Days marked rest before
 * days off existed (day_log) still count as kept, as they did then.
 */
export function useStreak(): Streak | undefined {
  return useLiveQuery(async () => {
    const today = toLocalDate()
    const trained = new Set<LocalDate>()
    const sessions = (await db.workout_session.toArray()).filter((s) => s.deleted_at === null && s.finished_at !== null)
    for (const s of sessions) trained.add(toLocalDate(new Date(s.started_at)))
    const workouts = (await db.fitbit_workout.toArray()).filter((w) => w.deleted_at === null)
    for (const d of fitbitTrainedDates(workouts, matchWorkouts(workouts, sessions))) trained.add(d)
    const rested = new Set<LocalDate>()
    for (const d of await db.day_log.toArray()) if (d.deleted_at === null && d.rest_day === true) rested.add(d.date)
    const held = new Set<LocalDate>()
    for (const off of await listDayOffs())
      for (const d of datesBetween(off.from, off.to === null || off.to > today ? today : off.to)) held.add(d)
    const statuses = dayStatuses(trained, rested, today, held)
    return { statuses, rested, held, current: currentStreak(statuses, today), longest: longestStreak(statuses) }
  })
}
