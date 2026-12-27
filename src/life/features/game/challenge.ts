/**
 * The weekly challenge: each Monday-to-Sunday week picks the habit done least often lately and asks
 * for one more day than usual ("Protein 145 g on 5 of 7 days"). The pick only reads days whose grace
 * window had closed by that Monday, so it is final from the start of the week and the same on every
 * device. Ties go to the name, then the id. Only habits planned on at least three days a week (every
 * day, or certain days) can be picked.
 */
import { canLogDate } from '../../data/dayRules'
import { indexLogsByDate, isDueOnDate } from '../habits/habitMetrics'
import type { Habit, HabitLog } from '../habits/types'
import { CHALLENGE_LOOKBACK_DAYS } from './config'
import { addDays, mondaysBetween, weekDates } from './dates'

/** Days a habit is planned on in a week, or 0 when its plan is a quota (times a week or month). */
export function plannedDays(habit: Pick<Habit, 'frequency'>): number {
  const f = habit.frequency
  if (f.type === 'daily') return 7
  if (f.type === 'specific_days') return new Set(f.days ?? []).size
  return 0
}

/** The days the pick reads for a week: CHALLENGE_LOOKBACK_DAYS ending five days before Monday. */
export function lookback(monday: string): { from: string; to: string } {
  const to = addDays(monday, -5)
  return { from: addDays(to, -(CHALLENGE_LOOKBACK_DAYS - 1)), to }
}

export interface ChallengePick {
  habit: Habit
  /** Share of due days done in the lookback, 0..1. */
  rate: number
  planned: number
  target: number
}

/** The habit a week's challenge is about, with its target, or null when none qualifies. */
export function pickChallenge(
  habits: Habit[],
  logs: HabitLog[],
  monday: string,
): ChallengePick | null {
  const { from, to } = lookback(monday)
  const picks: ChallengePick[] = []
  for (const habit of habits) {
    if (habit.id == null) continue
    if (habit.archivedAt && habit.archivedAt.slice(0, 10) <= monday) continue
    const planned = plannedDays(habit)
    if (planned < 3) continue
    const own = indexLogsByDate(logs.filter((l) => l.habitId === habit.id))
    let due = 0
    let done = 0
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (!isDueOnDate(habit, d, own)) continue
      due += 1
      if (own.get(d)?.completed) done += 1
    }
    if (due === 0) continue
    const rate = done / due
    // The epsilon keeps 12 of 28 on 7 planned days at 3 (not 2.999…), so the target is 4.
    const target = Math.min(planned, Math.max(1, Math.floor(rate * planned + 1e-9) + 1))
    picks.push({ habit, rate, planned, target })
  }
  picks.sort(
    (a, b) =>
      a.rate - b.rate ||
      a.habit.name.localeCompare(b.habit.name) ||
      String(a.habit.id).localeCompare(String(b.habit.id)),
  )
  return picks[0] ?? null
}

export type ChallengeDay = 'done' | 'missed' | 'off' | 'open' | 'future'

export interface Challenge {
  habitId: string
  habitName: string
  monday: string
  target: number
  planned: number
  /** Monday to Sunday. */
  days: ChallengeDay[]
  /** Days done so far this week. */
  landed: number
  won: boolean
  /** Days left in the week, today included (0 once the week is over). */
  daysLeft: number
}

/** A week's challenge and where it stands on `today`. */
export function weeklyChallenge(
  habits: Habit[],
  logs: HabitLog[],
  monday: string,
  today: string,
): Challenge | null {
  const pick = pickChallenge(habits, logs, monday)
  if (!pick) return null
  const own = indexLogsByDate(logs.filter((l) => l.habitId === pick.habit.id))
  const dates = weekDates(monday)
  const days = dates.map((d): ChallengeDay => {
    if (own.get(d)?.completed) return 'done'
    if (d > today) return 'future'
    if (!isDueOnDate(pick.habit, d, own)) return 'off'
    if (canLogDate(d, today) && !own.get(d)?.missed) return 'open'
    return 'missed'
  })
  const landed = days.filter((d) => d === 'done').length
  const sunday = dates[6]!
  const daysLeft = today > sunday ? 0 : dates.filter((d) => d >= today).length
  return {
    habitId: pick.habit.id as string,
    habitName: pick.habit.name,
    monday,
    target: pick.target,
    planned: pick.planned,
    days,
    landed,
    won: landed >= pick.target,
    daysLeft,
  }
}

/** Every week's challenge from the week of `from` to the week of `today`, oldest first. */
export function challengeHistory(
  habits: Habit[],
  logs: HabitLog[],
  from: string,
  today: string,
): Challenge[] {
  return mondaysBetween(from, today)
    .map((monday) => weeklyChallenge(habits, logs, monday, today))
    .filter((c): c is Challenge => c !== null)
}
